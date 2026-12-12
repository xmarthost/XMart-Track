// XMart: browser translators (Chrome / Edge "Translate this page") and some extensions replace the
// text of the page with their own elements. React then cannot find the text it wants to remove and
// the page stops with "Failed to execute 'removeChild' on 'Node'". Here such a remove or insert is
// skipped (the node is already gone from that place) instead of stopping the whole page.
// See https://github.com/facebook/react/issues/11538

if (typeof Node === 'function' && Node.prototype && !Node.prototype.xmGuarded) {
  const { removeChild, insertBefore } = Node.prototype;
  Node.prototype.removeChild = function guardedRemoveChild(child) {
    if (child.parentNode !== this) {
      if (child.parentNode) {
        // moved somewhere else by the translator: take it out from there
        return removeChild.call(child.parentNode, child);
      }
      return child;
    }
    return removeChild.call(this, child);
  };
  Node.prototype.insertBefore = function guardedInsertBefore(node, reference) {
    if (reference && reference.parentNode !== this) {
      return this.appendChild(node);
    }
    return insertBefore.call(this, node, reference);
  };
  Node.prototype.xmGuarded = true;
}
