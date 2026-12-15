export default function imageSizing() {
  return (tree) => {
    function visit(node) {
      if (node.type === 'image' && node.title) {
        const styles = [];
        const title = node.title.replace(/(^|\s)(w|width|h|height)\s*=\s*([1-9][0-9]*(?:px|%))(?=\s|$)/gi,
          (_, _space, name, value) => {
            const property = name.toLowerCase().startsWith('w') ? 'width' : 'height';
            styles.push(`${property}:${value}`);
            return '';
          }).trim();
        if (styles.length) {
          node.title = title || null;
          node.data ??= {};
          node.data.hProperties = { ...node.data.hProperties, style: styles.join(';') };
        }
      }
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
  };
}
