import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Full readiness check — probes database, Redis, and storage.
   * GET /api/v1/health
   */
  @Get()
  async check() {
    return this.healthService.check();
  }

  /**
   * Liveness probe — process is alive.
   * GET /api/v1/health/live
   */
  @Get('live')
  live() {
    return this.healthService.live();
  }
}
