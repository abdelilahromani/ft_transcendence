import { prisma } from "../utils/prisma";
import type {
  UpdateProfileInput,
} from "../validators/user.validator";


export async function updateProfileService(
  updateId: string,
  data: UpdateProfileInput
) {
  
}