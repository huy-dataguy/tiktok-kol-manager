import { Module } from '@nestjs/common';
import { DiscoveryService } from '../../application/services/discovery.service';
import { KolService } from '../../application/services/kol.service';
import { VideoService } from '../../application/services/video.service';
import { DiscoveryController } from '../http/discovery.controller';
import { KolsController } from '../http/kols.controller';
import { VideosController } from '../http/videos.controller';
import { ExportController } from '../http/sync.controller';

@Module({
  providers: [KolService, VideoService, DiscoveryService],
  controllers: [KolsController, VideosController, ExportController, DiscoveryController],
  exports: [KolService, VideoService, DiscoveryService],
})
export class KolModule {}
