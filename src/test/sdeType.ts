import {
  http,
  HttpResponse,
  type JsonBodyType,
  type HttpResponseResolver,
  type RequestHandler,
} from 'msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { SDE_TEST_RELEASE } from '@/test/msw';

export const sdeRecordUrl = (table: string, key: number | string) =>
  `${SDE_API_BASE}/${SDE_TEST_RELEASE}/${table}/${key}.json`;

export function sdeRecordHandler(
  table: string,
  key: number | string,
  resolver: HttpResponseResolver
): RequestHandler {
  return http.get(sdeRecordUrl(table, key), resolver);
}

export interface TypePayload {
  type_id?: number;
  name?: string;
  description?: string;
  group_id: number;
  published?: boolean;
  volume?: number;
  packaged_volume?: number;
  dogma_attributes?: { attribute_id: number; value: number }[];
  dogma_effects?: { effect_id: number; is_default: boolean }[];
}

function typeRecord(typeId: number, type: TypePayload) {
  return {
    typeID: typeId,
    name: { en: type.name ?? '' },
    description: { en: type.description ?? '' },
    groupID: type.group_id,
    published: type.published ?? true,
    volume: type.volume,
    packagedVolume: type.packaged_volume,
  };
}

function dogmaRecord(type: TypePayload) {
  return {
    dogmaAttributes: (type.dogma_attributes ?? []).map((a) => ({
      attributeID: a.attribute_id,
      value: a.value,
    })),
    dogmaEffects: (type.dogma_effects ?? []).map((e) => ({
      effectID: e.effect_id,
      isDefault: e.is_default,
    })),
  };
}

export function sdeTypeHandlers(typeId: number, type: TypePayload): RequestHandler[] {
  return [
    sdeRecordHandler('types', typeId, () => HttpResponse.json(typeRecord(typeId, type))),
    sdeRecordHandler('typeDogma', typeId, () => HttpResponse.json(dogmaRecord(type))),
  ];
}

const fileId = (file: unknown) => Number(String(file).replace(/\.json$/, ''));

export function sdeAnyTypeHandlers(
  payload: (typeId: number) => TypePayload,
  onType: (typeId: number) => Promise<void> | void = () => {}
): RequestHandler[] {
  return [
    http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/types/:file`, async ({ params }) => {
      const typeId = fileId(params.file);
      await onType(typeId);
      return HttpResponse.json(typeRecord(typeId, payload(typeId)));
    }),
    http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/typeDogma/:file`, ({ params }) =>
      HttpResponse.json(dogmaRecord(payload(fileId(params.file))))
    ),
  ];
}

export function sdeAnyTypeFails(): RequestHandler {
  return http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/types/:file`, () => HttpResponse.error());
}

export function sdeRecordJson(
  table: string,
  key: number | string,
  body: JsonBodyType
): RequestHandler {
  return sdeRecordHandler(table, key, () => HttpResponse.json(body));
}

export function sdeAnySystemHandler(
  system: (systemId: number) => { name: string; security: number }
): RequestHandler {
  return http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/mapSolarSystems/:file`, ({ params }) => {
    const { name, security } = system(fileId(params.file));
    return HttpResponse.json({ name: { en: name }, securityStatus: security });
  });
}

export function sdeAnyRecordHandler(
  table: string,
  record: (key: number) => JsonBodyType
): RequestHandler {
  return http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/${table}/:file`, ({ params }) =>
    HttpResponse.json(record(fileId(params.file)))
  );
}
