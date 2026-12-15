import { createFieldWorker, listUsers } from '../services/admin.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getUsers = asyncHandler(async (req, res) => {
  const result = await listUsers({ role: req.query.role });
  res.status(200).json(new ApiResponse(200, result, 'Users retrieved successfully'));
});

export const provisionFieldWorker = asyncHandler(async (req, res) => {
  const worker = await createFieldWorker(req.body);
  res
    .status(201)
    .json(new ApiResponse(201, { user: worker }, 'Field worker account created successfully'));
});
