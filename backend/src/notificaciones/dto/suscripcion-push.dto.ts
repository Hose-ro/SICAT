import { Type } from 'class-transformer';
import {
  IsObject,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';

class ClavesPushDto {
  @MaxLength(200)
  @IsString()
  p256dh: string;

  @MaxLength(100)
  @IsString()
  auth: string;
}

export class BajaPushDto {
  @MaxLength(1000)
  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: true })
  endpoint: string;
}

/** Lo que entrega `PushSubscription.toJSON()` del navegador. */
export class SuscripcionPushDto extends BajaPushDto {
  @ValidateNested()
  @Type(() => ClavesPushDto)
  @IsObject()
  keys: ClavesPushDto;
}
