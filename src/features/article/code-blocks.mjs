function element(tag, children = [], properties = {}) {
  return { type: 'codeBlockElement', data: { hName: tag, hProperties: properties }, children };
}

export default function codeBlocks() {
  return (tree) => {
    function visit(node) {
      if (node.type !== 'code') {
        if (node.children) node.children = node.children.map(visit);
        return node;
      }

      let body = node;
      const collapse = /^collapse(?:\s+caption=(?:"([^"]*)"|'([^']*)'))?$/.exec(node.meta?.trim() ?? '');
      if (collapse) {
        const caption = (collapse[1] ?? collapse[2])?.trim() || 'Code block';
        node.meta = null;
        const summary = element('summary', [{ type: 'text', value: caption }]);
        body = element('details', [summary, node]);
      }
      return element('div', [element('code-copy'), body], { className: ['code-block'] });
    }
    visit(tree);
  };
}
