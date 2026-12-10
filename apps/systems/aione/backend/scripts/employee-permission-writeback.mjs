export async function processEmployeePermissions({api,erp}){
 const pending=await api('/connector/employee-permissions/commands');
 for(const command of pending.commands||[]){
  const receipt=await erp('erp-employee-permissions.py',command);
  await api('/connector/employee-permissions/receipt',receipt);
 }
 if(pending.commands?.length)await api('/connector/employees',await erp('export-erp-employees.py'));
}
