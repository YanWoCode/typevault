// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use anyhow::Result;
use chrono::{DateTime, Utc};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

/// 备份信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupInfo {
    pub id: String,
    pub timestamp: String,
    pub original_path: String,
    pub backup_path: String,
    pub family: Option<String>,
    pub style: Option<String>,
    pub file_size: u64,
    pub file_hash: String,
    pub restored: bool,
    pub restored_at: Option<String>,
}

/// 备份过滤器
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BackupFilter {
    pub family: Option<String>,
    pub from_date: Option<String>,
    pub to_date: Option<String>,
    pub only_not_restored: bool,
}

/// 清理策略
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanupPolicy {
    pub keep_days: Option<u32>,
    pub keep_count: Option<u32>,
}

/// 备份错误类型
#[derive(Debug, thiserror::Error, Serialize)]
pub enum BackupError {
    #[error("文件不存在: {0}")]
    FileNotFound(String),

    #[error("磁盘空间不足，需要 {need}MB，可用 {available}MB")]
    InsufficientSpace { need: u64, available: u64 },

    #[error("目标路径已存在不同版本")]
    Conflict { existing_hash: String, backup_hash: String },

    #[error("备份文件损坏: {0}")]
    Corrupted(String),

    #[error("数据库错误: {0}")]
    DatabaseError(String),

    #[error("IO 错误: {0}")]
    IoError(String),
}

impl From<rusqlite::Error> for BackupError {
    fn from(e: rusqlite::Error) -> Self {
        BackupError::DatabaseError(e.to_string())
    }
}

impl From<std::io::Error> for BackupError {
    fn from(e: std::io::Error) -> Self {
        BackupError::IoError(e.to_string())
    }
}

/// 备份管理器
pub struct BackupManager {
    base_dir: PathBuf,
    db_path: PathBuf,
    conn: Mutex<Connection>,
}

impl BackupManager {
    /// 创建备份管理器
    pub fn new() -> Result<Self, BackupError> {
        let home = std::env::var("HOME")
            .map_err(|_| BackupError::IoError("无法获取 HOME 环境变量".to_string()))?;

        let base_dir = PathBuf::from(home).join(".typevault");
        let db_path = base_dir.join("backup.db");

        // 创建目录
        fs::create_dir_all(&base_dir)?;
        fs::create_dir_all(base_dir.join("backup"))?;
        fs::create_dir_all(base_dir.join("temp"))?;

        // 初始化数据库
        let conn = Connection::open(&db_path)?;
        conn.execute(
            "CREATE TABLE IF NOT EXISTS backups (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                original_path TEXT NOT NULL,
                backup_path TEXT NOT NULL,
                family TEXT,
                style TEXT,
                file_size INTEGER,
                file_hash TEXT,
                restored BOOLEAN DEFAULT FALSE,
                restored_at TEXT
            )",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_timestamp ON backups(timestamp)",
            [],
        )?;
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_family ON backups(family)",
            [],
        )?;
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_original_path ON backups(original_path)",
            [],
        )?;

        Ok(Self {
            base_dir,
            db_path,
            conn: Mutex::new(conn),
        })
    }

    /// 计算文件 SHA-256 哈希
    fn calculate_hash(data: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data);
        format!("{:x}", hasher.finalize())
    }

    /// 检查磁盘空间（跨平台）
    fn check_disk_space(&self, required_bytes: u64) -> Result<(), BackupError> {
        // 预留 2 倍空间
        let required = required_bytes * 2;

        // 使用 fs2 库获取磁盘可用空间（跨平台）
        let available = fs2::available_space(&self.base_dir)
            .map_err(|e| BackupError::IoError(format!("无法获取磁盘空间: {}", e)))?;

        if available < required {
            return Err(BackupError::InsufficientSpace {
                need: required / 1024 / 1024,
                available: available / 1024 / 1024,
            });
        }

        Ok(())
    }

    /// 备份字体文件
    pub fn backup_font(
        &self,
        path: &str,
        family: Option<&str>,
        style: Option<&str>,
    ) -> Result<BackupInfo, BackupError> {
        // 检查源文件
        let source_path = PathBuf::from(path);
        if !source_path.exists() {
            return Err(BackupError::FileNotFound(path.to_string()));
        }

        // 读取文件
        let font_data = fs::read(&source_path)?;
        let file_size = font_data.len() as u64;
        let file_hash = Self::calculate_hash(&font_data);

        // 检查磁盘空间
        self.check_disk_space(file_size)?;

        // 生成备份 ID 和目录
        let now: DateTime<Utc> = Utc::now();
        let timestamp = now.format("%Y%m%d_%H%M%S").to_string();
        let seq = now.timestamp_subsec_millis();
        let id = format!("{}_{:03}", timestamp, seq);
        let backup_dir = self.base_dir.join("backup").join(&id);

        // 创建备份目录
        fs::create_dir_all(&backup_dir)?;

        // 复制文件
        let file_name = source_path.file_name()
            .ok_or_else(|| BackupError::IoError("无效的文件名".to_string()))?;
        let backup_path = backup_dir.join(file_name);
        fs::copy(&source_path, &backup_path)?;

        let backup_path_str = backup_path.to_string_lossy().to_string();
        let timestamp_str = now.to_rfc3339();

        // 记录到数据库
        let conn = self.conn.lock().map_err(|_| {
            BackupError::DatabaseError("无法获取数据库锁".to_string())
        })?;

        conn.execute(
            "INSERT INTO backups (id, timestamp, original_path, backup_path, family, style, file_size, file_hash, restored, restored_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, NULL)",
            params![
                id,
                timestamp_str,
                path,
                backup_path_str,
                family,
                style,
                file_size as i64,
                file_hash,
            ],
        )?;

        Ok(BackupInfo {
            id,
            timestamp: timestamp_str,
            original_path: path.to_string(),
            backup_path: backup_path_str,
            family: family.map(|s| s.to_string()),
            style: style.map(|s| s.to_string()),
            file_size,
            file_hash,
            restored: false,
            restored_at: None,
        })
    }

    /// 恢复字体文件
    pub fn restore_font(
        &self,
        backup_id: &str,
        target_path: Option<&str>,
    ) -> Result<(), BackupError> {
        let conn = self.conn.lock().map_err(|_| {
            BackupError::DatabaseError("无法获取数据库锁".to_string())
        })?;

        // 查询备份记录
        let backup: BackupInfo = conn.query_row(
            "SELECT id, timestamp, original_path, backup_path, family, style, file_size, file_hash, restored, restored_at
             FROM backups WHERE id = ?1",
            params![backup_id],
            |row| {
                Ok(BackupInfo {
                    id: row.get(0)?,
                    timestamp: row.get(1)?,
                    original_path: row.get(2)?,
                    backup_path: row.get(3)?,
                    family: row.get(4)?,
                    style: row.get(5)?,
                    file_size: row.get::<_, i64>(6)? as u64,
                    file_hash: row.get(7)?,
                    restored: row.get::<_, i64>(8)? != 0,
                    restored_at: row.get(9)?,
                })
            },
        ).map_err(|_| BackupError::Corrupted(backup_id.to_string()))?;

        // 验证备份文件
        let backup_file = PathBuf::from(&backup.backup_path);
        if !backup_file.exists() {
            return Err(BackupError::Corrupted(backup_id.to_string()));
        }

        let backup_data = fs::read(&backup_file)?;
        let backup_hash = Self::calculate_hash(&backup_data);

        if backup_hash != backup.file_hash {
            return Err(BackupError::Corrupted(backup_id.to_string()));
        }

        // 确定目标路径
        let target = target_path
            .map(|p| PathBuf::from(p))
            .unwrap_or_else(|| PathBuf::from(&backup.original_path));

        // 检查目标路径是否已存在
        if target.exists() {
            let existing_data = fs::read(&target)?;
            let existing_hash = Self::calculate_hash(&existing_data);

            if existing_hash != backup.file_hash {
                return Err(BackupError::Conflict {
                    existing_hash,
                    backup_hash: backup.file_hash,
                });
            }
            // 文件相同，跳过
            return Ok(());
        }

        // 确保目标目录存在
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }

        // 复制文件
        fs::copy(&backup_file, &target)?;

        // 更新数据库
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE backups SET restored = 1, restored_at = ?1 WHERE id = ?2",
            params![now, backup_id],
        )?;

        Ok(())
    }

    /// 查询备份列表
    pub fn query_backups(&self, filter: BackupFilter) -> Result<Vec<BackupInfo>, BackupError> {
        let conn = self.conn.lock().map_err(|_| {
            BackupError::DatabaseError("无法获取数据库锁".to_string())
        })?;

        let mut sql = String::from(
            "SELECT id, timestamp, original_path, backup_path, family, style, file_size, file_hash, restored, restored_at FROM backups WHERE 1=1"
        );
        let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

        if let Some(ref family) = filter.family {
            sql.push_str(" AND family LIKE ?");
            params_vec.push(Box::new(format!("%{}%", family)));
        }

        if let Some(ref from_date) = filter.from_date {
            sql.push_str(" AND timestamp >= ?");
            params_vec.push(Box::new(from_date.clone()));
        }

        if let Some(ref to_date) = filter.to_date {
            sql.push_str(" AND timestamp <= ?");
            params_vec.push(Box::new(to_date.clone()));
        }

        if filter.only_not_restored {
            sql.push_str(" AND restored = 0");
        }

        sql.push_str(" ORDER BY timestamp DESC");

        let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

        let mut stmt = conn.prepare(&sql)?;
        let backups = stmt.query_map(params_refs.as_slice(), |row| {
            Ok(BackupInfo {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                original_path: row.get(2)?,
                backup_path: row.get(3)?,
                family: row.get(4)?,
                style: row.get(5)?,
                file_size: row.get::<_, i64>(6)? as u64,
                file_hash: row.get(7)?,
                restored: row.get::<_, i64>(8)? != 0,
                restored_at: row.get(9)?,
            })
        })?.collect::<Result<Vec<_>, _>>()?;

        Ok(backups)
    }

    /// 删除备份
    pub fn delete_backup(&self, backup_id: &str) -> Result<(), BackupError> {
        let conn = self.conn.lock().map_err(|_| {
            BackupError::DatabaseError("无法获取数据库锁".to_string())
        })?;

        // 查询备份路径
        let backup_path: String = conn.query_row(
            "SELECT backup_path FROM backups WHERE id = ?1",
            params![backup_id],
            |row| row.get(0),
        )?;

        // 删除备份目录
        let backup_file = PathBuf::from(&backup_path);
        if let Some(parent) = backup_file.parent() {
            fs::remove_dir_all(parent)?;
        }

        // 从数据库删除
        conn.execute("DELETE FROM backups WHERE id = ?1", params![backup_id])?;

        Ok(())
    }

    /// 清理旧备份
    pub fn cleanup_backups(&self, policy: CleanupPolicy) -> Result<u64, BackupError> {
        let conn = self.conn.lock().map_err(|_| {
            BackupError::DatabaseError("无法获取数据库锁".to_string())
        })?;

        let mut deleted_count = 0;

        // 按天数清理
        if let Some(days) = policy.keep_days {
            let cutoff = Utc::now() - chrono::Duration::days(days as i64);
            let cutoff_str = cutoff.to_rfc3339();

            let old_backups: Vec<(String, String)> = conn
                .prepare("SELECT id, backup_path FROM backups WHERE timestamp < ?1 AND restored = 0")?
                .query_map(params![cutoff_str], |row| Ok((row.get(0)?, row.get(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;

            for (id, backup_path) in old_backups {
                let backup_file = PathBuf::from(&backup_path);
                if let Some(parent) = backup_file.parent() {
                    if fs::remove_dir_all(parent).is_ok() {
                        conn.execute("DELETE FROM backups WHERE id = ?1", params![id])?;
                        deleted_count += 1;
                    }
                }
            }
        }

        // 按数量清理（保留最新的 N 个）
        if let Some(count) = policy.keep_count {
            let old_backups: Vec<(String, String)> = conn
                .prepare(
                    "SELECT id, backup_path FROM backups WHERE restored = 0 
                     ORDER BY timestamp DESC LIMIT -1 OFFSET ?1"
                )?
                .query_map(params![count as i32], |row| Ok((row.get(0)?, row.get(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;

            for (id, backup_path) in old_backups {
                let backup_file = PathBuf::from(&backup_path);
                if let Some(parent) = backup_file.parent() {
                    if fs::remove_dir_all(parent).is_ok() {
                        conn.execute("DELETE FROM backups WHERE id = ?1", params![id])?;
                        deleted_count += 1;
                    }
                }
            }
        }

        Ok(deleted_count)
    }
}

/// 全局备份管理器实例
static BACKUP_MANAGER: once_cell::sync::Lazy<BackupManager> =
    once_cell::sync::Lazy::new(|| {
        BackupManager::new().expect("无法创建备份管理器")
    });

/// 获取全局备份管理器
pub fn get_backup_manager() -> &'static BackupManager {
    &BACKUP_MANAGER
}
