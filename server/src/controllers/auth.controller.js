import {
  loginUser,
  logoutUser,
  registerCitizen,
  updateWorkerAvailability,
} from '../services/auth.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const result = await registerCitizen(req.body);
  res.status(201).json(new ApiResponse(201, result, 'Citizen account registered successfully'));
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.status(200).json(new ApiResponse(200, result, 'Logged in successfully'));
});

export const getMe = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(new ApiResponse(200, { user: req.user.toSafeJSON() }, 'Authenticated user retrieved'));
});

export const logout = asyncHandler(async (req, res) => {
  await logoutUser({
    jti: req.auth?.jti,
    exp: req.auth?.exp,
    userId: req.user._id,
  });

  res.status(200).json(new ApiResponse(200, null, 'Logged out successfully'));
});

export const setMyAvailability = asyncHandler(async (req, res) => {
  const user = await updateWorkerAvailability({
    userId: req.user._id,
    isAvailable: req.body.isAvailable,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { user }, 'Availability status updated successfully'));
});
