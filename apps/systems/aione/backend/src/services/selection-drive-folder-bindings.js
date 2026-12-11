// Explicit rollout allowlist. A renamed folder keeps its identity; an unrelated
// same-named folder cannot impersonate a member. Other employees are not enabled.
export function personalDriveBindings(rootFolderId) {
  return rootFolderId === '1_hCOozd_Het_7LqMXxHBwdk4ku37JFHs'
    ? {'1ty1FIx19CB9QSOIJOU4u2V8FBh25FlbD': '86000'}
    : {};
}
