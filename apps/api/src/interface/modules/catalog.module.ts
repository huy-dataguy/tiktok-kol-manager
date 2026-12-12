import { Module } from '@nestjs/common';
import { CatalogService } from '../../application/services/catalog.service';
import { SettingsController, TagsController } from '../http/catalog.controller';

@Module({
  providers: [CatalogService],
  controllers: [TagsController, SettingsController],
})
export class CatalogModule {}
