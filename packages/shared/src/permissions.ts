/** RN-PRM: toda ação é protegida por permissão, não por nome de papel. */
export const PERMISSIONS = {
  LANCE_DAR: 'lance.dar',
  CARTEIRA_VER: 'carteira.ver',
  CARTEIRA_DEPOSITAR: 'carteira.depositar',
  ARREMATES_VER: 'arremates.ver',
  LOTE_CRIAR: 'lote.criar',
  LOTE_CANCELAR: 'lote.cancelar',
  LOTES_PROPRIOS_VER: 'lotes.proprios.ver',
  CATALOGO_BUSCAR: 'catalogo.buscar',
} as const;
export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Papéis iniciais (dados, semeados na subida). Visitante = sem login, sem permissões privadas. */
export const DEFAULT_ROLES: { name: string; publicSignup: boolean; permissions: PermissionKey[] }[] = [
  {
    name: 'licitante',
    publicSignup: true,
    permissions: [PERMISSIONS.LANCE_DAR, PERMISSIONS.CARTEIRA_VER, PERMISSIONS.CARTEIRA_DEPOSITAR, PERMISSIONS.ARREMATES_VER],
  },
  {
    name: 'leiloeiro',
    publicSignup: true,
    permissions: [PERMISSIONS.LOTE_CRIAR, PERMISSIONS.LOTE_CANCELAR, PERMISSIONS.LOTES_PROPRIOS_VER, PERMISSIONS.CATALOGO_BUSCAR],
  },
];
