import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { getVercelOidcToken } from "@vercel/oidc";
import { realtimeAcceptanceBoundary } from './realtime-acceptance-boundary.js';
import { previewSelectionBoundary } from './selection-deployment-boundary.js';
import { workHomePreviewBoundary } from './work-home-preview-boundary.js';
import { workHomeReleaseTarget } from './work-home-release-target.js';
import {candidateAccess} from './work-candidate-access.js';

const STS_URL = "https://sts.googleapis.com/v1/token";
const IAM_CREDENTIALS_BASE = "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts";
const CURRENT_BACKEND_URL = "https://aione-backend-current-jjlnxogxta-an.a.run.app";
const ALLOWED_API_PATH = /^(?:v1(?:\/|$)|product-opportunities(?:\/|$))/;
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const cachedRunIdTokens = new Map();

function requiredEnv() {
  const env = {
    backendUrl: CURRENT_BACKEND_URL,
    projectNumber: String(process.env.GCP_PROJECT_NUMBER || "").trim(),
    serviceAccountEmail: String(process.env.GCP_SERVICE_ACCOUNT_EMAIL || "").trim(),
    poolId: String(process.env.GCP_WORKLOAD_IDENTITY_POOL_ID || "").trim(),
    providerId: String(process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID || "").trim()
  };
  const missing = Object.entries(env).filter(([, value]) => !value).map(([key]) => key);
  return { env, missing };
}

function decodeJwtPayload(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return {};
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
  } catch (_) {
    return {};
  }
}

function providerIdForVercelToken(env, token) {
  const payload = decodeJwtPayload(token);
  const issuer = String(payload.iss || "");
  const suffix = issuer === "https://oidc.vercel.com" ? "global" : "team";
  return `${env.providerId}-${suffix}`;
}

function gcpStsAudience(env, providerId) {
  return `//iam.googleapis.com/projects/${env.projectNumber}/locations/global/workloadIdentityPools/${env.poolId}/providers/${providerId}`;
}

function decodeJwtExpiry(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return 0;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return Number(parsed.exp || 0) * 1000;
  } catch (_) {
    return 0;
  }
}

async function exchangeVercelOidcForFederatedToken(env) {
  const subjectToken = await getVercelOidcToken();
  if (!subjectToken) throw new Error("vercel_oidc_token_unavailable");
  const providerId = providerIdForVercelToken(env, subjectToken);
  const audience = gcpStsAudience(env, providerId);

  const response = await fetch(STS_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      audience,
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      scope: "https://www.googleapis.com/auth/cloud-platform",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    const claims = decodeJwtPayload(subjectToken);
    console.error("AIONE GCP STS exchange failed", {
      status: response.status,
      providerId,
      audience,
      oidcIssuer: claims.iss || "",
      oidcAudience: claims.aud || "",
      oidcSubject: claims.sub || "",
      gcpError: payload.error || "",
      gcpErrorDescription: payload.error_description || "",
    });
    const error = new Error("gcp_sts_exchange_failed");
    error.status = response.status;
    throw error;
  }
  return payload.access_token;
}

async function getCloudRunIdToken(env) {
  const cachedRunIdToken = cachedRunIdTokens.get(env.backendUrl) || {token:'',expiresAt:0};
  if (cachedRunIdToken.token && cachedRunIdToken.expiresAt > Date.now() + 120000) {
    return cachedRunIdToken.token;
  }

  const federatedToken = await exchangeVercelOidcForFederatedToken(env);
  const url = `${IAM_CREDENTIALS_BASE}/${encodeURIComponent(env.serviceAccountEmail)}:generateIdToken`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${federatedToken}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ audience: env.backendUrl, includeEmail: true })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.token) {
    const error = new Error("gcp_generate_id_token_failed");
    error.status = response.status;
    throw error;
  }

  const cached = {
    token: payload.token,
    expiresAt: decodeJwtExpiry(payload.token) || Date.now() + 45 * 60 * 1000
  };
  cachedRunIdTokens.set(env.backendUrl,cached);
  return cached.token;
}

function enforceBodyLimit(value) {
  const size = Buffer.isBuffer(value) ? value.length : Buffer.byteLength(String(value));
  if (size > MAX_BODY_BYTES) {
    const error = new Error("request_body_too_large");
    error.status = 413;
    throw error;
  }
  return value;
}

async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return undefined;

  let parsedBody;
  try {
    parsedBody = req.body;
  } catch (error) {
    error.status = error.status || 400;
    throw error;
  }

  if (parsedBody !== undefined && parsedBody !== null) {
    if (Buffer.isBuffer(parsedBody)) return enforceBodyLimit(parsedBody);
    if (typeof parsedBody === "string") return enforceBodyLimit(parsedBody);
    return enforceBodyLimit(JSON.stringify(parsedBody));
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const error = new Error("request_body_too_large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

function forwardHeaders(req, cloudRunToken) {
  const headers = new Headers();
  const copy = [
    "authorization",
    "content-type",
    "accept",
    "sec-fetch-site",
    "x-aione-source-system",
    "x-aione-person-id",
    "x-aione-assignment-id",
    "x-aione-connector-token",
    "origin",
    "x-aione-request",
    "x-correlation-id",
    "idempotency-key"
  ];
  for (const key of copy) {
    const value = req.headers[key];
    if (typeof value === "string" && value) headers.set(key, value);
  }
  // Forward only our server session, never unrelated browser cookies.
  const sessionCookies=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('__Host-aione-session='));
  if(sessionCookies.length===1)headers.set('cookie',sessionCookies[0]);
  headers.set("x-serverless-authorization", `Bearer ${cloudRunToken}`);
  headers.set("x-aione-proxy", "vercel-wif-v1");
  // Vercel overwrites this system header; never forward a client-supplied
  // x-aione-client-address or generic proxy chain.
  const clientAddress=String(req.headers['x-vercel-forwarded-for']||'').trim();
  headers.set('x-aione-client-address',/^[0-9a-fA-F:.]{3,64}$/.test(clientAddress)?clientAddress:'unknown');
  return headers;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  try {
    const accessDenied=candidateAccess(req.headers);
    if(accessDenied){
      // The API must challenge with the same protection space as the page.
      // A JSON-only 401 cannot recover missing browser HTTP credentials.
      if(accessDenied.status===401)res.setHeader('www-authenticate','Basic realm="AIONE candidate", charset="UTF-8"');
      return sendJson(res,accessDenied.status,{error:accessDenied.error});
    }
    const { env, missing } = requiredEnv();
    if (missing.length) {
      return sendJson(res, 503, { error: "aione_bridge_not_configured", missing });
    }

    const requestUrl = new URL(req.url || "/", "https://aione.miwa-happyhouse.com");
    const rawPath = String(requestUrl.searchParams.get("__aione_path") || "").replace(/^\/+/, "");
    requestUrl.searchParams.delete("__aione_path");
    if (!rawPath || !ALLOWED_API_PATH.test(rawPath) || rawPath.includes("..")) {
      return sendJson(res, 404, { error: "aione_bridge_path_not_allowed" });
    }

    const realtime = realtimeAcceptanceBoundary(rawPath);
    if(realtime&&!realtime.allowed)return sendJson(res,403,{error:'realtime_acceptance_route_only'});
    const boundary = previewSelectionBoundary(rawPath, process.env.VERCEL_ENV);
    if (boundary) return sendJson(res, boundary.status, boundary.body);
    const workBoundary=workHomePreviewBoundary(rawPath,process.env.VERCEL_ENV,req.method);
    if(workBoundary)return sendJson(res,workBoundary.status,workBoundary.body);

    const body = await readBody(req);
    const query = requestUrl.searchParams.toString();
    // Preview runtime uses the existing authenticated candidate mode endpoint,
    // independent of the production service's version or release-mode switch.
    const previewRuntime = previewSelectionBoundary(rawPath, process.env.VERCEL_ENV, 200)?.body.mode === 'candidate';
    const routedPath = realtime ? realtime.path : previewRuntime ? 'v1/selection-candidate/mode' : rawPath;
    const candidatePath = /^v1\/selection-candidate(?:-connector)?(?:\/|$)/.test(routedPath);
    const releaseTarget=workHomeReleaseTarget(process.env);
    if(releaseTarget&&(realtime||candidatePath))return sendJson(res,403,{error:'isolated_work_candidate_only'});
    const upstreamBase = realtime ? realtime.backend : candidatePath ? process.env.AIONE_SELECTION_CANDIDATE_BACKEND_URL : releaseTarget?.url || env.backendUrl;
    const legacyCandidate='https://selection-acceptance---aione-backend-current-jjlnxogxta-an.a.run.app';
    const dedicatedCandidate='https://aione-acceptance-api-jjlnxogxta-an.a.run.app';
    if(candidatePath && ![legacyCandidate,dedicatedCandidate].includes(upstreamBase))throw Error('Selection candidate is not enabled');
    const audience=releaseTarget?.audience||(realtime?realtime.audience:candidatePath&&upstreamBase===dedicatedCandidate?dedicatedCandidate:env.backendUrl);
    const cloudRunToken = await getCloudRunIdToken({...env,backendUrl:audience});
    const upstreamUrl = `${upstreamBase}/api/${routedPath}${query ? `?${query}` : ""}`;
    const requestHeaders=forwardHeaders(req,cloudRunToken);
    if(releaseTarget){requestHeaders.delete('authorization');requestHeaders.set('x-aione-work-candidate-access',process.env.AIONE_CANDIDATE_ACCESS_TOKEN);}
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers: requestHeaders,
      body,
      redirect: "manual"
    });
    if(releaseTarget&&upstream.headers.get('x-aione-isolation')!=='work-candidate-v1'){
      await upstream.body?.cancel();throw Error('Work candidate isolation marker missing');
    }

    if(realtime){
      if(upstream.headers.get('x-aione-isolation')!=='test_realtime_pr262'){await upstream.body?.cancel();throw Error('Realtime isolation marker missing');}
      for(const key of ['x-aione-isolation','x-aione-revision'])res.setHeader(key,upstream.headers.get(key)||'unknown');
    }
    const runtimeBoundary = previewSelectionBoundary(rawPath, process.env.VERCEL_ENV, upstream.status);
    if (runtimeBoundary) {
      await upstream.body?.cancel();
      return sendJson(res, runtimeBoundary.status, runtimeBoundary.body);
    }

    if (!upstream.ok && !rawPath.startsWith('v1/auth/') && !rawPath.startsWith('v1/employee-auth-admin/')) {
      let upstreamBody = "";
      try { upstreamBody = (await upstream.clone().text()).slice(0, 600); } catch (_) { /* Diagnostic text is optional. */ }
      let backendHost = "";
      try { backendHost = new URL(upstreamBase).host; } catch (_) { /* Preserve the original upstream error. */ }
      console.warn("AIONE bridge upstream non-2xx", {
        method: req.method,
        rawPath,
        upstreamStatus: upstream.status,
        backendHost,
        upstreamBody
      });
    }

    res.statusCode = upstream.status;
    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("content-type", contentType);
    res.setHeader("cache-control", "no-store");
    const sessionHeaders=upstream.headers.getSetCookie?.()||[];
    const safeSessionHeaders=sessionHeaders.filter(value=>value.startsWith('__Host-aione-session=')&&/;\s*HttpOnly/i.test(value)&&/;\s*Secure/i.test(value));
    if(safeSessionHeaders.length)res.setHeader('set-cookie',safeSessionHeaders);
    const correlationId = upstream.headers.get("x-correlation-id");
    if (correlationId) res.setHeader("x-correlation-id", correlationId);
    const location = upstream.headers.get("location");
    if (location) res.setHeader("location", location);
    const contentDisposition = upstream.headers.get("content-disposition");
    if (contentDisposition) res.setHeader("content-disposition", contentDisposition);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) res.setHeader("content-length", contentLength);
    const contentTypeOptions = upstream.headers.get("x-content-type-options");
    if (contentTypeOptions) res.setHeader("x-content-type-options", contentTypeOptions);
    const assetId = upstream.headers.get("x-aione-asset-id");
    if (assetId) res.setHeader("x-aione-asset-id", assetId);

    if (!upstream.body) return res.end();
    if(contentType?.startsWith("text/event-stream")){
      res.setHeader("cache-control","no-store, no-transform");res.flushHeaders?.();
    }
    await pipeline(Readable.fromWeb(upstream.body),res);
  } catch (error) {
    if(res.headersSent||res.destroyed){if(!res.destroyed)res.end();return;}
    console.error("AIONE Vercel bridge request failed", {
      name: error?.name || "Error",
      message: error?.message || "unknown",
      status: error?.status || null
    });
    return sendJson(res, Number(error?.status) || 502, { error: "aione_bridge_upstream_failed" });
  }
}
