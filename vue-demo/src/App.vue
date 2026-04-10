<template>
  <div class="app-container">
    <h1>Vue3 Tree 懒加载 Demo</h1>
    <div class="tree-wrapper">
      <p class="tips">
        💡 提示：后端模拟了 300ms-2000ms 随机延迟，50% 概率返回错误
      </p>
      <el-tree
        ref="treeRef"
        :props="props"
        :load="loadNode"
        lazy
        show-line
        node-key="key"
        @node-click="handleNodeClick"
      >
        <template #default="{ node, data }">
          <span v-if="data.isErrorNode" class="error-node">
            {{ data.name }}
          </span>
          <span v-else>{{ node.label }}</span>
        </template>
      </el-tree>
    </div>
  </div>
</template>

<script>
import { ElMessage } from 'element-plus'

async function fetchWithRetry(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      console.log(`请求失败，第 ${i + 1} 次重试，错误:`, e.message);
      if (i === retries - 1) throw e;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

export default {
  name: 'App',
  data() {
    return {
      props: {
        label: 'name',
        children: 'children',
        isLeaf: 'leaf'
      }
    };
  },
  methods: {
    async loadNode(node, resolve) {
      console.log('loadNode 调用:', node.level, node.data?.key);
      
      // 根节点
      if (node.level === 0) {
        console.log('返回根节点');
        resolve([{ key: null, name: '根节点', leaf: false }]);
        return;
      }

      // 如果是错误节点，不应该通过 load 触发
      if (node.data && node.data.isErrorNode) {
        console.log('错误节点，跳过 load');
        resolve([]);
        return;
      }

      // 正常加载子节点
      await this.loadChildren(node, resolve);
    },

    async loadChildren(node, resolve) {
      let parentId = node.data.key;
      const requestParentId = parentId === null ? 'null' : parentId;
      
      console.log(`加载子节点，parentId: ${parentId}`);

      try {
        const data = await fetchWithRetry(
          `http://localhost:3000/api/children?parentId=${requestParentId}`
        );

        const children = data.map(item => ({
          key: item.id,
          name: item.name,
          leaf: item.isLeaf
        }));

        console.log(`加载成功，得到 ${children.length} 个子节点`);
        resolve(children);
      } catch (error) {
        console.error('加载失败:', error);
        ElMessage.error('加载失败，请点击错误节点重试');

        // 返回错误节点
        resolve([{
          key: `error-${parentId}-${Date.now()}`,
          name: '❌ 加载失败，点击重试',
          isErrorNode: true,
          leaf: true,
          parentKey: parentId,
          isRetrying: false  // 确保初始状态为 false
        }]);
      }
    },

    // 统一处理节点点击
    handleNodeClick(data, node) {
      console.log('点击节点:', data.name, 'isErrorNode:', data.isErrorNode);
      
      if (data.isErrorNode) {
        // 阻止事件冒泡，防止触发其他行为
        event?.stopPropagation();
        this.retryLoadErrorNode(data, node);
      }
    },

    // 重试错误节点
    async retryLoadErrorNode(errorData, errorNode) {
      // 防止重复点击
      if (errorData.isRetrying) {
        console.log('正在重试中，忽略重复点击');
        return;
      }
      
      console.log('开始重试，parentKey:', errorData.parentKey);
      
      // 设置重试中状态
      errorData.isRetrying = true;
      errorData.name = '⏳ 重试中...';
      this.$forceUpdate();

      try {
        // 准备请求参数
        let requestParentId = errorData.parentKey;
        if (requestParentId === null || requestParentId === 'null') {
          requestParentId = 'null';
        }
        
        console.log(`发起重试请求: /api/children?parentId=${requestParentId}`);
        
        // 发起请求（带重试）
        const childrenData = await fetchWithRetry(
          `http://localhost:3000/api/children?parentId=${requestParentId}`
        );

        console.log('重试成功，数据:', childrenData);

        const newChildren = childrenData.map(item => ({
          key: item.id,
          name: item.name,
          leaf: item.isLeaf
        }));

        // 获取父节点 - 多种方式尝试
        let parentNode = null;
        
        // 方式1: 通过 parentKey 获取
        const parentKey = errorData.parentKey;
        if (parentKey !== undefined) {
          parentNode = this.$refs.treeRef.getNode(parentKey);
          console.log('通过 parentKey 获取父节点:', parentKey, parentNode);
        }
        
        // 方式2: 如果方式1失败，通过 errorNode 的 parent 获取
        if (!parentNode && errorNode && errorNode.parent) {
          parentNode = errorNode.parent;
          console.log('通过 errorNode.parent 获取父节点:', parentNode);
        }
        
        // 方式3: 如果是根节点的子节点，特殊处理
        if (!parentNode && (parentKey === null || parentKey === 'null')) {
          parentNode = this.$refs.treeRef.getNode(null);
          console.log('通过 null 获取根节点:', parentNode);
        }
        
        if (parentNode) {
          console.log('找到父节点，开始替换');
          
          // 删除错误节点
          this.$refs.treeRef.remove(errorData);
          console.log('已删除错误节点');
          
          // 添加新子节点
          newChildren.forEach(child => {
            this.$refs.treeRef.append(child, parentNode);
            console.log('已添加子节点:', child.name);
          });
          
          ElMessage.success(`加载成功，共 ${newChildren.length} 条数据`);
        } else {
          console.error('找不到父节点，parentKey:', parentKey, 'errorNode:', errorNode);
          ElMessage.error('无法找到父节点，请刷新页面重试');
          
          // 恢复错误节点状态
          errorData.name = '❌ 找不到父节点，请刷新重试';
          errorData.isRetrying = false;
          this.$forceUpdate();
        }
      } catch (error) {
        console.error('重试失败:', error);
        
        // 重试失败，更新错误节点信息，保持原节点不变
        errorData.name = '❌ 重试失败，点击重试';
        errorData.isRetrying = false;  // 关键：重置标志位，允许再次重试
        errorData.lastError = error.message;
        
        ElMessage.error(`重试失败: ${error.message}`);
        this.$forceUpdate();
      }
    }
  }
};
</script>

<style scoped>
.app-container {
  padding: 20px;
  max-width: 800px;
  margin: 0 auto;
}

.tree-wrapper {
  margin-top: 20px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 20px;
}

.tips {
  margin-bottom: 20px;
  padding: 10px;
  background-color: #f4f4f5;
  border-radius: 4px;
  font-size: 14px;
  color: #606266;
}

.error-node {
  color: #f56c6c;
  cursor: pointer;
  text-decoration: underline;
}

.error-node:hover {
  color: #e6a23c;
}

.normal-node {
  color: #606266;
}
</style>