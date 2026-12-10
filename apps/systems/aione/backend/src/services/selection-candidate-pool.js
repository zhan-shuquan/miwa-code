import pg from 'pg';
// Explicit opt-in: never inherit production DATABASE_URL, DB_NAME, or DB_USER.
export function selectionCandidatePool(){
 if(process.env.AIONE_SELECTION_CANDIDATE_ENABLED!=='true')return null;
 const connectionString=process.env.AIONE_SELECTION_CANDIDATE_DATABASE_URL;
 if(!connectionString&&process.env.CANDIDATE_PASSWORD&&process.env.INSTANCE_UNIX_SOCKET?.startsWith('/cloudsql/miwa-aione:asia-northeast1:'))return new pg.Pool({host:process.env.INSTANCE_UNIX_SOCKET,database:'aione_selection_candidate',user:'aione_selection_candidate',password:process.env.CANDIDATE_PASSWORD,max:3,application_name:'aione-selection-candidate'});
 if(!connectionString)throw Error('Separate selection candidate database is required');
 const url=new URL(connectionString);
 if(!['postgres:','postgresql:'].includes(url.protocol)||url.pathname!=='/aione_selection_candidate'||decodeURIComponent(url.username)!=='aione_selection_candidate')throw Error('Candidate requires its own database and restricted role');
 return new pg.Pool({connectionString,max:3,application_name:'aione-selection-candidate'});
}
