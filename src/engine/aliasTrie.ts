// ============================================================
// AutoQuill — Matching Engine: Prefix Trie
// ============================================================
// A prefix trie built from all canonical keys + aliases +
// synonym dictionary entries. Used for partial/substring matching.

interface TrieNode {
  children: Map<string, TrieNode>;
  /** If this node marks the end of a word, store the canonical key(s) */
  values: Set<string>;
}

function createNode(): TrieNode {
  return { children: new Map(), values: new Set() };
}

export class AliasTrie {
  private root: TrieNode = createNode();

  /**
   * Insert a normalized string that maps to a canonical key.
   * The string is split into characters and inserted into the trie.
   */
  insert(normalized: string, canonicalKey: string): void {
    let node = this.root;
    for (const char of normalized) {
      if (!node.children.has(char)) {
        node.children.set(char, createNode());
      }
      node = node.children.get(char)!;
    }
    node.values.add(canonicalKey);
  }

  /**
   * Exact lookup: returns canonical keys if the full string
   * exists in the trie.
   */
  exactLookup(normalized: string): Set<string> | null {
    let node = this.root;
    for (const char of normalized) {
      if (!node.children.has(char)) return null;
      node = node.children.get(char)!;
    }
    return node.values.size > 0 ? node.values : null;
  }

  /**
   * Prefix search: returns all canonical keys that have entries
   * starting with the given prefix.
   */
  prefixSearch(prefix: string): Set<string> {
    let node = this.root;
    for (const char of prefix) {
      if (!node.children.has(char)) return new Set();
      node = node.children.get(char)!;
    }
    // Collect all values in the subtree
    return this.collectValues(node);
  }

  /**
   * Substring search: checks if the query appears as a substring
   * of any inserted string. Returns matching canonical keys.
   * This is O(n) across all entries — used as a fallback.
   */
  substringSearch(query: string): Set<string> {
    const results = new Set<string>();
    this.walkAll(this.root, '', (fullString, values) => {
      if (fullString.includes(query)) {
        for (const v of values) results.add(v);
      }
    });
    return results;
  }

  /** Recursively collect all values under a subtree */
  private collectValues(node: TrieNode): Set<string> {
    const result = new Set<string>(node.values);
    for (const child of node.children.values()) {
      for (const v of this.collectValues(child)) {
        result.add(v);
      }
    }
    return result;
  }

  /** Walk the entire trie and invoke callback for every terminal node */
  private walkAll(
    node: TrieNode,
    path: string,
    cb: (fullString: string, values: Set<string>) => void,
  ): void {
    if (node.values.size > 0) {
      cb(path, node.values);
    }
    for (const [char, child] of node.children) {
      this.walkAll(child, path + char, cb);
    }
  }

  /** Return the total number of entries inserted */
  get size(): number {
    let count = 0;
    this.walkAll(this.root, '', () => { count++; });
    return count;
  }
}
