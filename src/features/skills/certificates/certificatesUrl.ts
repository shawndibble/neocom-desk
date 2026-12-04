import { enumParam, enumSetParam, nullableTextParam, type UrlParamCodec } from '@/lib/urlState';
import { GRADES, type CertificateGrade, type CertificateSort } from './certificatesModel';

export const CERTIFICATE_SORTS: readonly CertificateSort[] = ['grade', 'name', 'time'];

const gradeKeys = GRADES.map(String);
const gradeSet = enumSetParam(gradeKeys);

const gradesParam: UrlParamCodec<ReadonlySet<CertificateGrade>> = {
  parse: (raw) => new Set([...gradeSet.parse(raw)].map((key) => Number(key) as CertificateGrade)),
  serialize: (value) => gradeSet.serialize(new Set([...value].map(String))),
};

export const CERTIFICATE_PARAMS = {
  'certs.group': nullableTextParam(),
  'certs.grades': gradesParam,
  'certs.sort': enumParam(CERTIFICATE_SORTS, 'grade'),
};
