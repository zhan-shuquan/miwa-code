import express from 'express';
import {uploadJsonLimit} from '../services/selection-upload-policy.js';

// Authentication bodies must not inherit the much larger asset upload allowance.
// Install before any general parser so rejected requests never reach auth handlers.
export function installRequestBodyParsers(app) {
  app.use(['/api/v1/auth/activation', '/api/v1/employee-auth-admin/activation', '/api/v1/employee-invitations'], express.json({limit:'8kb'}));
  app.use('/api/v1/devices',express.json({limit:'12kb'}));
  app.use(['/api/v1/discovery/sources','/api/v1/discovery/workspace'],express.json({limit:'64kb'}));
  app.use(express.json({limit:uploadJsonLimit}));
}
