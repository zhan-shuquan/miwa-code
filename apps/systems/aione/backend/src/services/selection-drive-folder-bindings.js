// Explicit rollout allowlist. A renamed folder keeps its identity; an unrelated
// same-named folder cannot impersonate a member. Shared by reception and /me.
export function personalDriveBindings(rootFolderId) {
  return rootFolderId === '1_hCOozd_Het_7LqMXxHBwdk4ku37JFHs'
    ? {'1ty1FIx19CB9QSOIJOU4u2V8FBh25FlbD': '86000', '1sOFL3s1uc0o4V0FKuknuy7WAFnN4Hx5d': '86001'}
    : {};
}

export function personalDriveSubmissionFolder(personId, role) {
  if (role === 'external') return null;
  const matches = Object.entries(personalDriveBindings('1_hCOozd_Het_7LqMXxHBwdk4ku37JFHs')).filter(([, member]) => member === personId);
  if (matches.length !== 1) return null;
  return {url: 'https://drive.google.com/drive/folders/' + matches[0][0]};
}
