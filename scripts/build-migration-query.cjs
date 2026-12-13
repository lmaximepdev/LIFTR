// Construit le corps JSON d'une requête « database/query » de l'API Management Supabase :
// la migration et son enregistrement dans supabase_migrations.schema_migrations, dans une
// seule transaction (en cas d'erreur, rien n'est appliqué). Méthode utilisée pour déployer
// LIFTR sans mot de passe de base : voir docs/DEPLOIEMENT-SUPABASE.md, §3.
//
// Usage : node scripts/build-migration-query.cjs supabase/migrations/<version>_<nom>.sql > migration.json
const fs = require('node:fs');
const path = require('node:path');

const file = process.argv[2];
if (!file) throw new Error('Usage : node scripts/build-migration-query.cjs <fichier de migration .sql>');
const base = path.basename(file, '.sql');
const [version, ...rest] = base.split('_');
const name = rest.join('_');
if (!/^\d{14}$/.test(version) || !name) throw new Error(`Nom de migration inattendu : ${base}`);
const sql = fs.readFileSync(file, 'utf8');
const tag = '$liftr_migration$';
if (sql.includes(tag)) throw new Error('Le texte de la migration contient le délimiteur réservé');
const query = [
  'begin;',
  sql,
  `;\ninsert into supabase_migrations.schema_migrations (version, name, statements) values ('${version}', '${name}', array[${tag}${sql}${tag}]);`,
  'commit;',
].join('\n');
process.stdout.write(JSON.stringify({ query }));
