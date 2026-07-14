# 农智管家 - 部署指南

## 项目简介

农智管家是一款面向农村父母的AI智慧种植助手，提供病虫害智能识别、智能灌溉建议、种植知识库、市场行情查询等功能。

## 项目结构

```
nongzhiguanjia/
├── index.html          # 主页面
├── style.css           # 样式文件
├── app.js              # 前端JavaScript
├── server.js           # Node.js后端服务
├── package.json        # 依赖配置
├── .env.example        # 环境变量模板
└── README.md           # 项目说明
```

## 快速开始

### 1. 纯前端部署（无需后端）

如果只是展示，可以直接部署前端文件：

```bash
# 进入项目目录
cd nongzhiguanjia

# 直接用浏览器打开（功能受限，使用模拟数据）
open index.html
```

### 2. 完整功能部署（推荐）

#### 步骤1：安装依赖

```bash
cd nongzhiguanjia
npm install
```

#### 步骤2：配置API密钥

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件，填入真实的API密钥
```

需要注册的API服务：

| 服务 | 注册地址 | 用途 | 费用 |
|------|---------|------|------|
| 和风天气 | https://dev.qweather.com/ | 实时天气数据 | 免费额度 |
| 百度AI | https://ai.baidu.com/ | 植物/病虫害识别 | 免费额度 |
| 通义千问 | https://dashscope.aliyun.com/ | AI深度解读 | 免费额度 |

#### 步骤3：启动服务

```bash
npm start
```

服务将在 http://localhost:3000 启动

#### 步骤4：访问应用

打开浏览器访问：http://localhost:3000

## 部署到云端

### 部署到 Vercel（推荐）

1. 注册 [Vercel](https://vercel.com/) 账号
2. 安装 Vercel CLI：`npm i -g vercel`
3. 在项目目录执行：`vercel`
4. 按提示完成部署

### 部署到 Netlify

1. 注册 [Netlify](https://www.netlify.com/) 账号
2. 将项目推送到 GitHub
3. 在 Netlify 中连接 GitHub 仓库
4. 自动部署

### 部署到自有服务器

```bash
# 使用 PM2 进程管理器
npm install -g pm2
pm2 start server.js --name "nongzhiguanjia"
pm2 save
pm2 startup
```

## API接口说明

### 天气查询
```
GET /api/weather
返回：实时天气 + 3天预报
```

### 病虫害识别
```
POST /api/recognize
参数：{ image: "base64图片数据" }
返回：识别结果 + 置信度
```

### AI深度解读
```
POST /api/analyze
参数：{ pestName: "病虫害名称" }
返回：AI生成的防治建议
```

### 健康检查
```
GET /api/health
返回：服务状态和各API配置情况
```

## 注意事项

1. **API密钥安全**：生产环境务必使用后端代理，不要在前端暴露API密钥
2. **图片大小**：上传图片建议不超过5MB，过大的图片会影响识别速度
3. **浏览器兼容**：支持Chrome、Safari、Edge等现代浏览器
4. **移动端适配**：已针对手机屏幕进行优化，支持iOS和Android

## 技术栈

- 前端：HTML5 + CSS3 + Vanilla JavaScript
- 后端：Node.js + Express
- API：和风天气 + 百度AI + 通义千问
- 数据存储：浏览器 localStorage

- ## 在线访问地址

- 需代理
- https://nongzhiguanjia-production.up.railway.app/index.html

## 联系方式

如有问题或建议，欢迎反馈！
