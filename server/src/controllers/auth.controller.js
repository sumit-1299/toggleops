import { validateRegisterInput } from '../validators/auth.validator.js';
import { registerUser } from '../services/auth.service.js';

export async function register(req, res) {
  const input = validateRegisterInput(req.body);
  const user = await registerUser(input);

  return res.status(201).json({
    success: true,
    data: {
      user,
    },
  });
}
