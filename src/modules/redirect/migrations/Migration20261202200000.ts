import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261202200000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "topojs_redirect" ("id" text not null, "path" text not null, "target" text not null, "status_code" integer not null default 301, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "topojs_redirect_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_topojs_redirect_deleted_at" ON "topojs_redirect" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_topojs_redirect_path_unique" ON "topojs_redirect" ("path") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "topojs_tracked_handle" ("id" text not null, "entity" text not null, "entity_id" text not null, "handle" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "topojs_tracked_handle_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_topojs_tracked_handle_deleted_at" ON "topojs_tracked_handle" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_topojs_tracked_handle_entity_entity_id_unique" ON "topojs_tracked_handle" ("entity", "entity_id") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "topojs_redirect" cascade;`);
    this.addSql(`drop table if exists "topojs_tracked_handle" cascade;`);
  }
}
