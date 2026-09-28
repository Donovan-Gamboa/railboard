use tauri_plugin_sql::{Migration, MigrationKind};

fn migrations() -> Vec<Migration> {
  vec![Migration {
    version: 1,
    description: "create_jobs",
    sql: include_str!("../migrations/0001_create_jobs.sql"),
    kind: MigrationKind::Up,
  }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:railboard.db", migrations())
        .build(),
    )
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use sqlx::{Connection, SqliteConnection};

  #[tokio::test]
  async fn job_numbers_are_unique_ignoring_case() {
    let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
    for m in super::migrations() {
      sqlx::raw_sql(m.sql).execute(&mut db).await.unwrap();
    }
    let insert = "INSERT INTO jobs (job_number, name, production_date) VALUES ($1, 'Ann', '2026-09-01')";
    sqlx::query(insert).bind("J0042").execute(&mut db).await.unwrap();
    let err = sqlx::query(insert).bind("j0042").execute(&mut db).await.unwrap_err();
    // plugin-sql sends this Display text to JS, where isUniqueJobNumberError() matches it.
    assert!(err.to_string().contains("UNIQUE constraint failed: jobs.job_number"), "{err}");
  }
}
