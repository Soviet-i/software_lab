# MSHD 课程演示版

Spring Boot 3（Java 17）+ Vue 3（TypeScript、Element Plus、ECharts）+ MySQL 8.4 + Nginx，一套 Docker Compose 同时用于本地开发与云服务器部署。

## 启动

需要 Docker Desktop 并处于 Linux 容器模式。在仓库根目录操作。首次启动时，如果还没有 `.env`，先复制 `.env.example` 为 `.env`，设置数据库密码，并为六个 `MSHD_PASSWORD_*` 分别填写不同的 12–64 位随机密码（建议用 32 位随机字母数字）。用户名为变量末尾的角色小写，例如 `admin`。账户只在用户表为空时初始化，重新启动保留原密码和角色。

```powershell
docker compose up -d --build --wait
docker compose ps
```

浏览器打开 `http://localhost:8088`，页面显示“全部就绪”说明 Nginx 代理、后端和数据库已连通。接口检查：`http://localhost:8088/api/health`。

登录、上报和查询见[核心接口设计表](docs/项目文档.md#核心接口设计表)。本地验收需要 Node.js 22 以上和 FFmpeg，构建镜像后运行 `node --test backend/src/test/system.test.mjs`。脚本创建临时 Docker 网络、应用和 MySQL，执行 Java 测试与接口压测，结束时释放测试容器。

```powershell
docker compose logs -f backend   # 查看后端日志
docker compose down              # 停止容器，保留数据库数据
docker compose down -v           # 停止并清空数据库卷
```

## 开发约定

- 后端源码在 `backend/src`，前端源码在 `frontend/src`。改完执行 `docker compose up -d --build` 重新构建；本机不需要安装 Java、Maven、Node 或 MySQL。
- 数据库变更写成 `backend/src/main/resources/db/migration/` 下版本递增的新迁移文件，应用启动时由 Flyway 自动执行。
- 本机调试地址：前端 `http://localhost:8088`，后端 `http://localhost:8080/api`，MySQL `127.0.0.1:3308`（用户和密码见 `.env`）。后端与数据库端口只绑定本机回环地址，对外只有 Nginx 的 `HTTP_PORT`。
- 对外部署时使用独立的 `.env`，通过 HTTPS 反向代理提供登录和接口服务，仅向代理开放应用端口。
- `.env` 不提交到 Git；镜像由容器内多阶段构建生成，后端使用 Java 17，前端构建使用 Node 22。
