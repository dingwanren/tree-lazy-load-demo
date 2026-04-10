import { useState, useCallback, useRef } from 'react';
import { Tree, message } from 'antd';
import './App.css';

// 请求重试函数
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

function App() {
  const [treeData, setTreeData] = useState([
    { key: 'root', title: '根节点', isLeaf: false, children: [] }
  ]);
  const [expandedKeys, setExpandedKeys] = useState([]);
  const retryingRef = useRef({});
  const loadingRef = useRef({});

  // 查找节点
  const findNode = (list, key) => {
    for (const node of list) {
      if (node.key === key) return node;
      if (node.children && node.children.length > 0) {
        const found = findNode(node.children, key);
        if (found) return found;
      }
    }
    return null;
  };

  // 懒加载数据
  const onLoadData = async (node) => {
    const { key, children, isErrorNode } = node;
    
    console.log('loadData 调用:', key, 'isErrorNode:', isErrorNode, 'children长度:', children?.length);

    // 下面这几个return好像让tree展开时的异步加载动画丢失了(未修复)

    // 1. 如果是错误节点，跳过（但返回 Promise 让组件知道不需要加载）
    if (isErrorNode) {
      console.log('错误节点，跳过 loadData');
      return;
    }

    // 2. 检查是否已经有正常子节点数据
    if (children && children.length > 0) {
      const hasNormalData = children.some(child => !child.isErrorNode);
      if (hasNormalData) {
        console.log('已有正常数据，跳过加载');
        return;
      }
    }

    // 3. 检查是否已经有错误节点
    if (children && children.length > 0) {
      const hasErrorNode = children.some(child => child.isErrorNode === true);
      if (hasErrorNode) {
        console.log('已有错误节点，跳过重复加载');
        return;
      }
    }

    // 4. 防止重复请求
    if (loadingRef.current[key]) {
      console.log('正在加载中，跳过重复请求');
      return;
    }

    // 设置加载锁
    loadingRef.current[key] = true;

    const requestParentId = key === 'root' ? 'null' : key;
    
    console.log(`加载子节点，parentKey: ${key}, 请求参数: ${requestParentId}`);

    try {
      const data = await fetchWithRetry(
        `http://localhost:3000/api/children?parentId=${requestParentId}`
      );

      console.log(`加载成功，得到 ${data.length} 个子节点`);

      const newChildren = data.map(item => ({
        key: String(item.id),
        title: item.name,
        isLeaf: item.isLeaf,
        children: []
      }));

      // 更新树数据
      setTreeData((prevTree) => {
        return updateTreeData(prevTree, key, newChildren);
      });
    } catch (error) {
      console.error('加载失败:', error);
      
      // 再次检查是否已经有错误节点，避免重复插入
      setTreeData((prevTree) => {
        const currentNode = findNode(prevTree, key);
        if (currentNode && currentNode.children) {
          const hasErrorNode = currentNode.children.some(child => child.isErrorNode === true);
          if (hasErrorNode) {
            console.log('错误节点已存在，跳过重复插入');
            return prevTree;
          }
        }
        
        message.error('加载失败，请点击错误节点重试');
        return insertErrorNode(prevTree, key);
      });
      
      // 重新抛出错误，让 Ant Design 知道加载失败
      throw error;
    } finally {
      delete loadingRef.current[key];
    }
  };

  // 统一处理节点点击
  const handleNodeClick = useCallback((_, node) => {
    console.log('点击节点:', node.key, 'isErrorNode:', node.isErrorNode);

    if (node.isErrorNode) {
      retryLoadErrorNode(node);
    }
  }, []);

  // 重试错误节点
  const retryLoadErrorNode = async (errorNode) => {
    if (retryingRef.current[errorNode.key]) {
      console.log('正在重试中，忽略重复点击');
      return;
    }

    console.log('开始重试，parentKey:', errorNode.parentKey);

    retryingRef.current[errorNode.key] = true;

    // 更新错误节点显示
    setTreeData((prevTree) => {
      return updateErrorNodeTitle(prevTree, errorNode.key, '⏳ 重试中...');
    });

    try {
      let requestParentId = errorNode.parentKey;
      if (requestParentId === 'root') {
        requestParentId = 'null';
      }
      
      console.log(`发起重试请求: /api/children?parentId=${requestParentId}`);

      const childrenData = await fetchWithRetry(
        `http://localhost:3000/api/children?parentId=${requestParentId}`
      );

      console.log('重试成功，数据:', childrenData);

      const newChildren = childrenData.map(item => ({
        key: String(item.id),
        title: item.name,
        isLeaf: item.isLeaf,
        children: []
      }));

      setTreeData((prevTree) => {
        return replaceErrorNodeWithChildren(prevTree, errorNode.parentKey, errorNode.key, newChildren);
      });

      // 自动展开父节点
      if (!expandedKeys.includes(errorNode.parentKey)) {
        setExpandedKeys(prev => [...prev, errorNode.parentKey]);
      }

      message.success(`加载成功，共 ${childrenData.length} 条数据`);
    } catch (error) {
      console.error('重试失败:', error);

      setTreeData((prevTree) => {
        return updateErrorNodeTitle(prevTree, errorNode.key, '❌ 重试失败，点击重试');
      });

      message.error(`重试失败: ${error.message}`);
    } finally {
      delete retryingRef.current[errorNode.key];
    }
  };

  // 更新树数据（替换子节点）
  const updateTreeData = (list, key, children) => {
    return list.map((node) => {
      if (node.key === key) {
        return { ...node, children };
      }
      if (node.children && node.children.length > 0) {
        return {
          ...node,
          children: updateTreeData(node.children, key, children)
        };
      }
      return node;
    });
  };

  // 插入错误节点
  const insertErrorNode = (list, parentKey) => {
    return list.map((node) => {
      if (node.key === parentKey) {
        // 确保不重复添加
        if (node.children && node.children.some(child => child.isErrorNode === true)) {
          return node;
        }
        
        const errorNode = {
          key: `error-${parentKey}-${Date.now()}`,
          title: '❌ 加载失败，点击重试',
          isErrorNode: true,
          isLeaf: true,
          parentKey: parentKey,
          isRetrying: false
        };
        const existingChildren = node.children || [];
        return { ...node, children: [...existingChildren, errorNode] };
      }
      if (node.children && node.children.length > 0) {
        return {
          ...node,
          children: insertErrorNode(node.children, parentKey)
        };
      }
      return node;
    });
  };

  // 替换错误节点为真实子节点
  const replaceErrorNodeWithChildren = (list, parentKey, errorKey, childrenData) => {
    return list.map((node) => {
      if (node.key === parentKey) {
        const filteredChildren = (node.children || []).filter(child => child.key !== errorKey);
        return { ...node, children: [...filteredChildren, ...childrenData] };
      }
      if (node.children && node.children.length > 0) {
        return {
          ...node,
          children: replaceErrorNodeWithChildren(node.children, parentKey, errorKey, childrenData)
        };
      }
      return node;
    });
  };

  // 更新错误节点标题
  const updateErrorNodeTitle = (list, errorKey, newTitle) => {
    return list.map((node) => {
      if (node.key === errorKey && node.isErrorNode) {
        return { ...node, title: newTitle };
      }
      if (node.children && node.children.length > 0) {
        return {
          ...node,
          children: updateErrorNodeTitle(node.children, errorKey, newTitle)
        };
      }
      return node;
    });
  };

  // 自定义节点渲染
  const renderTitle = (node) => {
    if (node.isErrorNode) {
      return <span className="error-node">{node.title}</span>;
    }
    return <span className="normal-node">{node.title}</span>;
  };

  return (
    <div className="app-container">
      <h1>React Tree 懒加载 Demo</h1>
      <div className="tree-wrapper">
        <p className="tips">
          💡 提示：后端模拟了 300ms-2000ms 随机延迟，30% 概率返回错误
        </p>
        <Tree
          showLine
          loadData={onLoadData}
          treeData={treeData}
          expandedKeys={expandedKeys}
          onExpand={(keys) => setExpandedKeys(keys)}
          onClick={handleNodeClick}
          titleRender={renderTitle}
        />
      </div>
    </div>
  );
}

export default App;