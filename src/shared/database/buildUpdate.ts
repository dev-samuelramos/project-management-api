export type UpdateSet = {
    sql: string;       // ex.: "name = $1, due_date = $2"
    values: unknown[]; // valores na ordem dos placeholders
};


// Monta o trecho SET de um UPDATE apenas com os campos que foram enviados.
//
// - undefined = "não mexa neste campo"
// - null      = "limpe este campo" (vira NULL no banco)
//
// Segurança: percorremos o columnMap (lista fixa de colunas permitidas) e NÃO as chaves
// do objeto recebido. Assim nenhum nome de coluna vem de dado do usuário.
//
// Devolve null se não há nada para atualizar.
export function buildUpdateSet(
  data: Record<string, unknown>,
  columnMap: Record<string, string>, // { campoDoObjeto: 'coluna_no_banco' }
): UpdateSet | null {
  const assignments: string[] = [];
  const values: unknown[] = [];

  for (const [field, column] of Object.entries(columnMap)) {
    const value = data[field];
    if (value === undefined) continue;

    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  }

  if (assignments.length === 0) return null;
  return { sql: assignments.join(', '), values };
}