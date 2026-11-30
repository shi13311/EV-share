import { Router } from 'express';
import {
  getMyVehicles,
  getMyVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  setPrimaryVehicle
} from '../controllers/vehicle.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateCreateVehicle, validateUpdateVehicle } from '../validators/vehicle.validator.js';

const router = Router();

// CRITICAL ROLE RULE: Only authenticated users with role = 'driver' can access Vehicle APIs
router.use(requireAuth, requireRole('driver'));

// CRUD & Primary Vehicle routes
router.get('/', getMyVehicles);
router.get('/:id', getMyVehicleById);
router.post('/', validateCreateVehicle, createVehicle);
router.patch('/:id', validateUpdateVehicle, updateVehicle);
router.delete('/:id', deleteVehicle);
router.patch('/:id/primary', setPrimaryVehicle);

export default router;
