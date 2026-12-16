/**
 * 读取 ComfyUI 桌面端（Electron）LocalStorage 里的画布草稿，并转成 API prompt 图。
 *
 * Electron 的 LocalStorage 是 Chromium LevelDB：目录里有 *.ldb（SST，块可能 Snappy 压缩）
 * 和 *.log（WAL，WriteBatch）。这里不依赖第三方库，按 LevelDB 格式把两者合并，
 * 再按 key 取最新一条记录。
 */
const fs = require('node:fs');
const path = require('node:path');
const DRAFT_PREFIX = 'Comfy.Workflow.Draft.v2:'

function readVarint(buf, start) {
  let value = 0
  let shift = 0
  let pos = start
  for (let i = 0; i < 10 && pos < buf.length; i += 1) {
    const byte = buf[pos]
    pos += 1
    value += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) return { value, next: pos }
    shift += 7
  }
  throw new Error('varint 不完整')
}

function readVarintBig(buf, start) {
  let value = 0n
  let shift = 0n
  let pos = start
  for (let i = 0; i < 10 && pos < buf.length; i += 1) {
    const byte = buf[pos]
    pos += 1
    value |= BigInt(byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value, next: pos }
    shift += 7n
  }
  throw new Error('varint 不完整')
}

function snappyDecompress(input) {
  let pos = 0
  const expected = readVarint(input, pos).value
  pos = readVarint(input, pos).next
  const out = Buffer.allocUnsafe(expected)
  let written = 0
  while (pos < input.length && written < expected) {
    const tag = input[pos]
    pos += 1
    const type = tag & 3
    if (type === 0) {
      let length = tag >> 2
      if (length < 60) {
        length += 1
      } else {
        const extra = length - 59
        length = 0
        for (let i = 0; i < extra; i += 1) length += input[pos + i] * 2 ** (8 * i)
        pos += extra
        length += 1
      }
      input.copy(out, written, pos, pos + length)
      written += length
      pos += length
      continue
    }
    let length
    let offset
    if (type === 1) {
      length = ((tag >> 2) & 7) + 4
      offset = ((tag & 0xe0) << 3) | input[pos]
      pos += 1
    } else if (type === 2) {
      length = (tag >> 2) + 1
      offset = input[pos] | (input[pos + 1] << 8)
      pos += 2
    } else {
      length = (tag >> 2) + 1
      offset = input[pos] | (input[pos + 1] << 8) | (input[pos + 2] << 16) | (input[pos + 3] << 24)
      pos += 4
    }
    if (offset <= 0 || offset > written) throw new Error('snappy 回填偏移无效')
    for (let i = 0; i < length && written < expected; i += 1) {
      out[written] = out[written - offset]
      written += 1
    }
  }
  return out.subarray(0, written)
}

function readBlock(data, offset, size) {
  if (offset < 0 || size < 0 || offset + size + 5 > data.length) return null
  const kind = data[offset + size]
  const raw = data.subarray(offset, offset + size)
  if (kind === 0) return raw
  if (kind === 1) return snappyDecompress(raw)
  return null
}

function* parseBlockEntries(block) {
  if (!block || block.length < 4) return
  const restartCount = block.readUInt32LE(block.length - 4)
  const dataEnd = block.length - 4 - restartCount * 4
  let pos = 0
  let previousKey = Buffer.alloc(0)
  while (pos < dataEnd) {
    const shared = readVarint(block, pos)
    const nonShared = readVarint(block, shared.next)
    const valueLength = readVarint(block, nonShared.next)
    pos = valueLength.next
    if (pos + nonShared.value + valueLength.value > dataEnd) break
    const key = Buffer.concat([previousKey.subarray(0, shared.value), block.subarray(pos, pos + nonShared.value)])
    pos += nonShared.value
    const value = block.subarray(pos, pos + valueLength.value)
    pos += valueLength.value
    previousKey = key
    yield { key, value }
  }
}

function parseHandle(buf, start) {
  const offset = readVarintBig(buf, start)
  const size = readVarintBig(buf, offset.next)
  return {
    offset: Number(offset.value),
    size: Number(size.value),
    next: size.next,
  }
}

function readSstEntries(data) {
  const entries = []
  if (data.length < 48) return entries
  const footer = data.subarray(data.length - 48)
  let handle
  try {
    const meta = parseHandle(footer, 0)
    handle = parseHandle(footer, meta.next)
  } catch {
    return entries
  }
  const indexBlock = readBlock(data, handle.offset, handle.size)
  if (!indexBlock) return entries
  for (const entry of parseBlockEntries(indexBlock)) {
    let dataHandle
    try {
      dataHandle = parseHandle(entry.value, 0)
    } catch {
      continue
    }
    const block = readBlock(data, dataHandle.offset, dataHandle.size)
    if (!block) continue
    for (const item of parseBlockEntries(block)) {
      if (item.key.length < 8) continue
      const tag = item.key.readBigUInt64LE(item.key.length - 8)
      const type = Number(tag & 0xffn)
      if (type !== 1) continue
      entries.push({
        key: item.key.subarray(0, item.key.length - 8).toString('latin1'),
        value: Buffer.from(item.value),
        seq: tag >> 8n,
      })
    }
  }
  return entries
}

function readLogRecords(data) {
  const records = []
  let pos = 0
  let fragments = null
  const blockSize = 32768
  while (pos + 7 <= data.length) {
    const blockOffset = pos % blockSize
    const left = blockSize - blockOffset
    if (left < 7) {
      pos += left
      continue
    }
    const length = data.readUInt16LE(pos + 4)
    const type = data[pos + 6]
    const end = pos + 7 + length
    if (end > data.length) break
    const payload = data.subarray(pos + 7, end)
    pos = end
    if (type === 1) {
      if (fragments === null) records.push(payload)
      else {
        fragments.push(payload)
        records.push(Buffer.concat(fragments))
        fragments = null
      }
    } else if (type === 2) {
      fragments = [payload]
    } else if (type === 3) {
      if (fragments !== null) fragments.push(payload)
    } else if (type === 4) {
      if (fragments !== null) {
        fragments.push(payload)
        records.push(Buffer.concat(fragments))
        fragments = null
      }
    }
  }
  return records
}

function recordEntries(buffer) {
  const entries = []
  if (buffer.length < 12) return entries
  const base = buffer.readBigUInt64LE(0)
  const count = buffer.readUInt32LE(8)
  let pos = 12
  for (let index = 0; index < count; index += 1) {
    if (pos >= buffer.length) break
    const tag = buffer[pos]
    pos += 1
    if (tag === 1) {
      const keyLength = readVarint(buffer, pos)
      pos = keyLength.next
      const key = buffer.subarray(pos, pos + keyLength.value)
      pos += keyLength.value
      const valueLength = readVarint(buffer, pos)
      pos = valueLength.next
      const value = buffer.subarray(pos, pos + valueLength.value)
      pos += valueLength.value
      entries.push({ key: key.toString('latin1'), value: Buffer.from(value), seq: base + BigInt(index) })
    } else if (tag === 0) {
      const keyLength = readVarint(buffer, pos)
      pos = keyLength.next
      pos += keyLength.value
      entries.push({ key: buffer.subarray(pos - keyLength.value, pos).toString('latin1'), value: null, seq: base + BigInt(index) })
    } else {
      break
    }
  }
  return entries
}

/** 读取一个 Chromium LocalStorage leveldb 目录，返回 key -> value(Buffer) 的最新值。 */
function readLevelDb(localStorageDir) {
  const merged = new Map()
  const consider = (entry) => {
    if (!entry || typeof entry.key !== 'string') return
    const current = merged.get(entry.key)
    if (!current || entry.seq > current.seq) merged.set(entry.key, entry)
  }
  let files = []
  try {
    files = fs.readdirSync(localStorageDir).filter((name) => name.endsWith('.ldb') || name.endsWith('.log'))
  } catch {
    return merged
  }
  for (const name of files) {
    let data
    try {
      data = fs.readFileSync(path.join(localStorageDir, name))
    } catch {
      continue
    }
    try {
      if (name.endsWith('.ldb')) {
        for (const entry of readSstEntries(data)) consider(entry)
      } else {
        for (const record of readLogRecords(data)) {
          for (const entry of recordEntries(record)) consider(entry)
        }
      }
    } catch {
      /* 单个文件损坏/格式不认识时跳过，不阻塞其他文件 */
    }
  }
  const result = new Map()
  for (const [key, entry] of merged) {
    if (entry.value !== null) result.set(key, entry.value)
  }
  return result
}

function decodeLocalStorageValue(value) {
  if (!value || value.length === 0) return ''
  const enc = value[0]
  const body = value.subarray(1)
  if (enc === 0) return body.toString('utf16le')
  if (enc === 1) return body.toString('latin1')
  return value.toString('utf8')
}

/**
 * 返回指定 ComfyUI 桌面端安装（installation id）的本地画布草稿列表（按更新时间倒序）。
 * 每项：{ key, id, name, updatedAt, graph }，graph 是 ComfyUI UI 格式的工作流。
 */
function readCanvasDrafts(partitionId, desktopAppDir) {
  const dir = path.join(desktopAppDir, 'Partitions', String(partitionId), 'Local Storage', 'leveldb')
  const entries = readLevelDb(dir)
  const drafts = []
  for (const [key, value] of entries) {
    if (!key.includes(DRAFT_PREFIX)) continue
    if (!/^_https?:\/\/127\.0\.0\.1:\d+\x00\x01/.test(key)) continue
    try {
      const text = decodeLocalStorageValue(value)
      const parsed = JSON.parse(text)
      if (!parsed || typeof parsed.data !== 'string') continue
      const graph = JSON.parse(parsed.data)
      if (!graph || typeof graph !== 'object' || !Array.isArray(graph.nodes) || graph.nodes.length === 0) continue
      drafts.push({
        key,
        id: key.slice(key.indexOf(DRAFT_PREFIX) + DRAFT_PREFIX.length),
        updatedAt: Number(parsed.updatedAt ?? graph.updatedAt ?? 0) || 0,
        graph,
      })
    } catch {
      /* 跳过无法解析的草稿 */
    }
  }
  const order = new Map()
  for (const [key, value] of entries) {
    if (!key.includes('Comfy.Workflow.DraftIndex.v2:') || key.includes(DRAFT_PREFIX)) continue
    try {
      const index = JSON.parse(decodeLocalStorageValue(value))
      if (index && Array.isArray(index.order)) {
        index.order.forEach((id, position) => {
          const entry = index.entries?.[id]
          order.set(id, { position, name: entry?.name ?? '' })
        })
      }
    } catch {
      /* ignore */
    }
  }
  for (const draft of drafts) {
    const meta = order.get(draft.id)
    draft.name = meta?.name ?? ''
    draft.position = meta?.position ?? -1
  }
  drafts.sort((a, b) => b.updatedAt - a.updatedAt || b.position - a.position)
  return drafts
}

function isWidgetSpec(spec) {
  if (!Array.isArray(spec) || spec.length === 0) return false
  const type = spec[0]
  const options = spec[1] && typeof spec[1] === 'object' ? spec[1] : {}
  if (options.forceInput === true) return false
  if (Array.isArray(type)) return true
  return typeof type === 'string' && ['STRING', 'INT', 'FLOAT', 'BOOLEAN', 'COMBO'].includes(type)
}

/** 把 ComfyUI 前端 UI 格式工作流转成 API prompt 格式（依赖 /object_info 判断 widget 顺序）。 */
function uiGraphToApi(uiGraph, objectInfo) {
  if (!uiGraph || typeof uiGraph !== 'object' || !Array.isArray(uiGraph.nodes)) return null
  if (!objectInfo || typeof objectInfo !== 'object') return null
  const nodesById = new Map()
  for (const node of uiGraph.nodes) {
    if (!node || typeof node !== 'object' || node.id === undefined || node.id === null) continue
    nodesById.set(String(node.id), node)
  }
  const linkTypeCompatible = (a, b) => {
    const left = String(a ?? '').trim()
    const right = String(b ?? '').trim()
    if (left === '' || right === '' || left === '*' || right === '*') return true
    const leftTypes = left.split(',').map((value) => value.trim())
    const rightTypes = right.split(',').map((value) => value.trim())
    return leftTypes.some((value) => value === '*' || rightTypes.includes(value))
  }
  const links = new Map()
  for (const link of Array.isArray(uiGraph.links) ? uiGraph.links : []) {
    if (Array.isArray(link) && link.length >= 5) {
      links.set(link[0], {
        originId: String(link[1]),
        originSlot: Number(link[2]) || 0,
        type: link[5] ?? '',
      })
    } else if (link && typeof link === 'object' && link.id !== undefined) {
      links.set(link.id, {
        originId: String(link.origin_id),
        originSlot: Number(link.origin_slot) || 0,
        type: link.type ?? '',
      })
    }
  }
  const resolved = new Map()
  // 解析一条连线的真实来源：被旁路（mode=4）的节点按 ComfyUI 规则用同类型输入顶替输出。
  const resolveLink = (linkId, visiting = new Set()) => {
    const key = String(linkId)
    if (resolved.has(key)) return resolved.get(key)
    if (visiting.has(key)) return null
    const link = links.get(linkId) ?? links.get(key)
    if (!link) return null
    const origin = nodesById.get(link.originId)
    if (!origin || origin.mode === 2) return null
    if (origin.mode !== 4) {
      const source = [link.originId, link.originSlot]
      resolved.set(key, source)
      return source
    }
    const inputs = Array.isArray(origin.inputs) ? origin.inputs : []
    const outputs = Array.isArray(origin.outputs) ? origin.outputs : []
    const outputType = outputs[link.originSlot]?.type
    const targetType = link.type || outputType
    const matches = (input) =>
      input &&
      typeof input === 'object' &&
      linkTypeCompatible(input.type, outputType) &&
      linkTypeCompatible(input.type, targetType)
    const byIndex = inputs[link.originSlot]
    const input = matches(byIndex) ? byIndex : inputs.find(matches)
    visiting.add(key)
    const source = input && input.link !== null && input.link !== undefined ? resolveLink(input.link, visiting) : null
    visiting.delete(key)
    resolved.set(key, source)
    return source
  }
  const graph = {}
  for (const node of uiGraph.nodes) {
    if (!node || typeof node !== 'object' || node.id === undefined || node.id === null) continue
    if (node.mode === 2 || node.mode === 4) continue
    const type = String(node.type ?? '')
    const info = objectInfo[type]
    if (!info || typeof info !== 'object') continue
    const specs = [
      ...Object.entries(info.input?.required ?? {}),
      ...Object.entries(info.input?.optional ?? {}),
    ]
    const inputs = {}
    const values = node.widgets_values
    if (values && typeof values === 'object' && !Array.isArray(values)) {
      for (const [name, spec] of specs) {
        if (isWidgetSpec(spec) && Object.prototype.hasOwnProperty.call(values, name)) inputs[name] = values[name]
      }
    } else if (Array.isArray(values)) {
      let index = 0
      for (const [name, spec] of specs) {
        if (!isWidgetSpec(spec)) continue
        if (index >= values.length) break
        inputs[name] = values[index]
        index += 1
        if (spec[1] && typeof spec[1] === 'object' && spec[1].control_after_generate === true) index += 1
      }
    }
    for (const input of Array.isArray(node.inputs) ? node.inputs : []) {
      if (!input || typeof input !== 'object' || input.link === null || input.link === undefined) continue
      const source = resolveLink(input.link)
      if (source && typeof input.name === 'string') inputs[input.name] = source
    }
    graph[String(node.id)] = { class_type: type, inputs }
  }
  return graph
}

module.exports = { DRAFT_PREFIX, readLevelDb, readCanvasDrafts, uiGraphToApi };