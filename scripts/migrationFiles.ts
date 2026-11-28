import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// Pasta com os arquivos .sql (relativa a este script)
export const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');

const UP_MARKER = '-- migrate:up';
const DOWN_MARKER = '-- migrate:down';

export interface Migration {
  name: string; // nome do arquivo, ex.: 001_create_users.sql
  up: string;   // SQL para aplicar
  down: string; // SQL para desfazer
}

// Separa o conteúdo do arquivo nas duas seções (up e down)
function parseMigration(name: string, content: string): Pick<Migration, 'up' | 'down'> {
  const upIndex = content.indexOf(UP_MARKER);
  const downIndex = content.indexOf(DOWN_MARKER);

  if (upIndex === -1 || downIndex === -1 || downIndex < upIndex) {
    throw new Error(`Migration ${name} precisa ter as seções "${UP_MARKER}" e "${DOWN_MARKER}" (nesta ordem)`);
  }

  return {
    up: content.slice(upIndex + UP_MARKER.length, downIndex).trim(),
    down: content.slice(downIndex + DOWN_MARKER.length).trim(),
  };
}

// Lê todos os .sql em ordem alfabética (por isso o prefixo numérico 001_, 002_...)
export async function loadMigrations(): Promise<Migration[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort();
  const migrations: Migration[] = [];

  for (const file of files) {
    const content = await readFile(path.join(MIGRATIONS_DIR, file), 'utf-8');
    migrations.push({ name: file, ...parseMigration(file, content) });
  }

  return migrations;
}