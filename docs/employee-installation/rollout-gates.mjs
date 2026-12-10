// Independent release gates; readiness never sends mail or grants permissions.
export const requiredEvidence = Object.freeze({
  web: ['originalPageBusinessAcceptance','productionDataReview','accountActivationAndRecipientAudit','productionReleaseApproved','productionSmokePassed'],
  mobile: ['originalPageBusinessAcceptance','productionDataReview','accountActivationAndRecipientAudit','productionReleaseApproved','productionSmokePassed','mobileEmployeeBusinessAcceptance','chinaMobileNetworkAcceptance'],
  pc: ['originalPageBusinessAcceptance','productionDataReview','accountActivationAndRecipientAudit','productionReleaseApproved','productionSmokePassed','pcEmployeeBusinessAcceptance','pcStorePublished','chinaPcNetworkAcceptance'],
});
export function evaluateRollout(channel,evidence={}) {
  const required=requiredEvidence[channel];
  if(!required)throw new Error('Unknown rollout channel');
  const missing=required.filter(key=>evidence[key]!==true);
  return {channel,missing,businessReady:missing.length===0,
    sendAllowed:missing.length===0&&evidence.ownerApprovedBulkSend===true};
}
