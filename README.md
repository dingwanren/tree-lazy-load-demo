# 树形数据懒加载 Demo

> 用于前端面试场景，展示树形数据懒加载、错误重试、加载体验优化等实战技巧

## 技术栈

- **后端**: JSON Server（模拟 API）
- **前端**: React + Ant Design / Vue3 + Element Plus
- **包管理**: pnpm workspace

## 项目结构

```
project-root/
├── server/              # JSON Server 模拟后端
│   ├── db.json          # 树形数据
│   ├── server.js        # 自定义服务（随机延迟+错误）
│   └── package.json
├── react-demo/          # React 版本
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx      # 核心组件
│   │   └── App.css
│   └── package.json
├── vue-demo/            # Vue3 版本
│   ├── src/
│   │   ├── main.js
│   │   ├── App.vue      # 核心组件
│   │   └── App.css
│   └── package.json
├── package.json         # 根配置
└── pnpm-workspace.yaml
```

## 启动方式

### 一次性启动所有服务（推荐）

```bash
pnpm install
pnpm run dev
```

这会同时启动：
- 后端服务: http://localhost:3000
- React 前端: http://localhost:5173
- Vue3 前端: http://localhost:5174

### 单独启动服务

```bash
# 只启动后端
pnpm run server

# 只启动 React
pnpm run dev:react

# 只启动 Vue3
pnpm run dev:vue
```

## 核心功能演示

### 1. 懒加载
- 点击节点才会加载子节点数据
- 加载中显示 loading 状态

### 2. 错误处理
- 后端 30% 概率返回 500 错误
- 加载失败时自动插入"❌ 加载失败，点击重试"节点
- 点击错误节点可重新加载

### 3. 请求层自动重试
- 使用 `fetchWithRetry` 函数
- 最多重试 3 次
- 指数退避策略：1s → 2s → 3s

### 4. 体验优化
- 加载中显示 loading 状态
- 错误节点明确标识，支持手动重试
- 请求层自动重试 + UI 层手动重试，双重保障

## 后端模拟特性

### 随机延迟
```javascript
// 300ms ~ 2000ms 随机延迟
const delay = Math.floor(Math.random() * 1700) + 300;
```

### 随机错误
```javascript
// 30% 概率返回 500 错误
if (Math.random() < 0.3) {
  res.status(500).json({ error: 'Simulated network error' });
}
```

## 面试要点

### 为什么需要懒加载？
- 数据量大时，一次性加载所有节点会导致页面卡顿
- 懒加载按需获取数据，提升首屏性能

### 错误处理的重要性
- 网络请求可能失败，需要优雅降级
- 提供重试机制，提升用户体验

### 指数退避策略
- 第一次失败后等待 1s 重试
- 第二次失败后等待 2s 重试
- 第三次失败后等待 3s 重试
- 避免短时间内频繁重试，加重服务器压力

### React vs Vue3 实现差异
- React: 使用 `loadData` 属性和状态管理
- Vue3: 使用 `load` 属性和组件选项

## 访问地址

- React Demo: http://localhost:5173
- Vue3 Demo: http://localhost:5174
- API 文档: http://localhost:3000/api/children?parentId=null
