const SKIP = new Set(['code', 'inlineCode', 'math', 'inlineMath', 'html'])
export const IMAGE_TOKEN = /\{\{img:([^{}\r\n]*)\}\}/g

/** @param {string} value */
export function imageTokenIndex(value) {
  const index = Number(value)
  return /^\d+$/.test(value) && Number.isSafeInteger(index) ? index : -1
}

/** @typedef {{ src?: string, alt?: string, caption?: string }} QuestionImage */

/** @param {{ images?: QuestionImage[] }} [options] */
export function remarkMarkdownContent({ images } = {}) {
  const hasImageList = Array.isArray(images)
  const pictures = hasImageList ? images : []
  return (/** @type {any} */ tree, /** @type {any} */ file) => {
    const used = new Set()
    const source = String(file)

    /** @param {QuestionImage} image @param {number} index */
    function takeImage(image, index) {
      const url = typeof image?.src === 'string' ? image.src.trim() : ''
      const key = url || index
      if (used.has(key)) return []
      used.add(key)
      return [{ type: 'image', url, alt: image?.alt || image?.caption || `Hình ${index + 1}`, title: image?.caption }]
    }

    function walk(node, allowImages = true) {
      if (SKIP.has(node.type) || !node.children) return
      const canInsertImage = allowImages && node.type !== 'link' && node.type !== 'linkReference'
      const [only] = node.children
      // remark-math hiểu $$...$$ cùng một dòng là inlineMath.
      if (node.type === 'paragraph' && node.children.length === 1 && only?.type === 'inlineMath' &&
        source.startsWith('$$', only.position.start.offset)) {
        only.data.hProperties.className = ['language-math', 'math-display']
      }

      node.children = node.children.flatMap((child) => {
        if (child.type !== 'text') {
          walk(child, canInsertImage)
          return [child]
        }
        return child.value.split(/(\r?\n|\{\{img:[^{}\r\n]*\}\})/).flatMap((part) => {
          if (!part) return []
          if (part === '\n' || part === '\r\n') return [{ type: 'break' }]
          const token = /^\{\{img:([^{}\r\n]*)\}\}$/.exec(part)
          if (!token || !canInsertImage) return [{ type: 'text', value: part }]
          const index = imageTokenIndex(token[1])
          if (index < 0) return []
          if (!hasImageList) return [{ type: 'text', value: part }]
          return index < pictures.length ? takeImage(pictures[index], index) : []
        })
      })
    }

    walk(tree)
    pictures.forEach((image, index) => {
      const children = takeImage(image, index)
      if (children.length) tree.children.push({ type: 'paragraph', children })
    })
  }
}
