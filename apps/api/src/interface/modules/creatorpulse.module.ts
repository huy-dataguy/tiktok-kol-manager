import { Module } from '@nestjs/common';
import { CreatorPulseService } from '../../application/services/creatorpulse.service';
import {
  CreatorPulseAnalyticsController,
  CreatorPulseCampaignsController,
  CreatorPulseCreatorsController,
  CreatorPulseDataController,
  CreatorPulseShortlistsController,
} from '../http/creatorpulse.controller';

@Module({
  providers: [CreatorPulseService],
  controllers: [
    CreatorPulseAnalyticsController,
    CreatorPulseCreatorsController,
    CreatorPulseShortlistsController,
    CreatorPulseCampaignsController,
    CreatorPulseDataController,
  ],
})
export class CreatorPulseModule {}
