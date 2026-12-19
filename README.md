# MSHD 课程演示版

Spring Boot 3（Java 17）+ Vue 3（TypeScript、Element Plus、ECharts）+ MySQL 8.4 + Nginx，一套 Docker Compose 同时用于本地开发与云服务器部署。

## 启动

需要 Docker Desktop 并处于 Linux 容器模式。在仓库根目录执行：

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

浏览器打开 `http://localhost:8088`，页面显示“全部就绪”说明 Nginx 代理、后端和数据库已连通。接口检查：`http://localhost:8088/api/health`。

```powershell
docker compose logs -f backend   # 查看后端日志
docker compose down              # 停止容器，保留数据库数据
docker compose down -v           # 停止并清空数据库卷
```

## 开发约定

- 后端源码在 `backend/src`，前端源码在 `frontend/src`。改完执行 `docker compose up -d --build` 重新构建；本机不需要安装 Java、Maven、Node 或 MySQL。
- 数据库变更写成 `backend/src/main/resources/db/migration/V2__说明.sql` 等新迁移文件，应用启动时由 Flyway 自动执行。
- 本机调试地址：前端 `http://localhost:8088`，后端 `http://localhost:8080/api`，MySQL `127.0.0.1:3308`（用户和密码见 `.env`）。后端与数据库端口只绑定本机回环地址，对外只有 Nginx 的 `HTTP_PORT`。
- 上线时把代码传到服务器，修改 `.env` 中的密码并把 `HTTP_PORT` 改为 80 后执行同样的 `docker compose up -d --build`；云服务器安全组只需放行 22、80（需要 HTTPS 时加 443），不要放行 3306。
- `.env` 不提交到 Git；镜像由容器内多阶段构建生成，后端使用 Java 17，前端构建使用 Node 22。
