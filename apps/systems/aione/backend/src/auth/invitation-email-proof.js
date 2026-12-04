// Email possession is proved only by a consumed first-password invitation.
// ERP still owns the employee, approved address and all business permissions.
export async function invitationEmailProof(c,employee) {
  if(!employee?.memberId||!employee.employeeId||!employee.loginEmail)return null;
  return (await c.query(`SELECT i.id,i.employee_id,i.email,i.used_at FROM aione_activation_invitations i
    JOIN aione_auth_credentials c ON c.person_id=i.person_id
    WHERE i.person_id=$1 AND i.employee_id=$2 AND i.email=$3 AND i.verifies_email
      AND i.used_at IS NOT NULL AND i.revoked_at IS NULL
      AND c.auth_epoch=i.auth_epoch+1 AND c.password_hash IS NOT NULL
    ORDER BY i.used_at DESC LIMIT 1`,[employee.memberId,employee.employeeId,employee.loginEmail.toLowerCase()])).rows[0]||null;
}
export async function applyInvitationEmailProof(c,employee,person) {
  if(employee.loginEmailVerified||!person?.metadata?.invitationEmailVerification)return employee;
  if(await invitationEmailProof(c,employee)) {
    employee.loginEmailVerified=true;
    employee.loginEmails=[employee.loginEmail.toLowerCase()];
  }
  return employee;
}
