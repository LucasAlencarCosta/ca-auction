/** Valores monetários sempre em centavos (inteiros). Moeda: BRL. */
export const formatBRL = (cents: number): string =>
  'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1.234,56" | "1234,56" | "1234.56" -> 123456. Retorna null se inválido ou com mais de 2 casas. */
export const parseBRLToCents = (input: string): number | null => {
  const s = input.replace(/[R$\s]/g, '').trim();
  if (!s) return null;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(parseFloat(normalized) * 100);
};
