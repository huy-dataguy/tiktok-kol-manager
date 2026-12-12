import { Global, Module } from '@nestjs/common';
import { AppRepository } from '../application/ports/app-repository';
import { DtkReadRepository } from '../application/ports/dtk-read-repository';
import { DtkAdminClient } from '../application/ports/dtk-admin-client';
import { KyselyAppRepository } from './repositories/kysely-app.repository';
import { KyselyDtkReadRepository } from './dtk/kysely-dtk-read.repository';
import { HttpDtkAdminClient } from './dtk/http-dtk-admin.client';

@Global()
@Module({
  providers: [
    { provide: AppRepository, useClass: KyselyAppRepository },
    { provide: DtkReadRepository, useClass: KyselyDtkReadRepository },
    { provide: DtkAdminClient, useClass: HttpDtkAdminClient },
  ],
  exports: [AppRepository, DtkReadRepository, DtkAdminClient],
})
export class InfrastructureModule {}
