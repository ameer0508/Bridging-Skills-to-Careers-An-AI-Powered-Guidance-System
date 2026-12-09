import { Request, Response, NextFunction } from 'express';
import AuthService from '../services/AuthService.js';

export function readRefreshCookie(req: Request, name = 'sb-refresh-token'): string | undefined {
  const fromParsed = req.cookies?.[name];
  if (typeof fromParsed === 'string' && fromParsed) return fromParsed;
  const rawHeader = req.headers.cookie;
  if (!rawHeader) return undefined;
  for (const part of rawHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return undefined;
}

class AuthController {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  /**
   * Registers a user and returns their initial session tokens.
   */
  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { fullName, email, password } = req.body;
      const result = await this.authService.register(fullName, email, password);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Authenticates a user's credentials and returns their tokens.
   */
  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = req.body;
      const result = await this.authService.login(email, password);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Logs out the user by revoking their refresh token session.
   */
  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refreshToken = req.body?.refreshToken || readRefreshCookie(req);
      if (!refreshToken) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Refresh token is required.',
            details: [{ field: 'refreshToken', issue: 'Refresh token is required' }],
          },
        });
        return;
      }
      await this.authService.logout(refreshToken);
      res.clearCookie('sb-refresh-token');
      res.status(200).json({
        success: true,
        message: 'Logged out successfully.',
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Validates and rotates the user session's refresh token.
   */
  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refreshToken = req.body?.refreshToken || readRefreshCookie(req);
      if (!refreshToken) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Refresh token is required.',
            details: [{ field: 'refreshToken', issue: 'Refresh token is required' }],
          },
        });
        return;
      }
      const result = await this.authService.refresh(refreshToken);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default AuthController;
