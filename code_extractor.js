#!/usr/bin/env node

/**
 * Smart Code Extractor - Web Edition
 * 
 * Usage:
 *   node code_extractor.js              # Start web server on port 3000
 *   node code_extractor.js --port 8080  # Start on custom port
 */

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Configuration
const PORT = process.argv.includes('--port')
  ? parseInt(process.argv[process.argv.indexOf('--port') + 1])
  : 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const TEMP_DIR = path.join(__dirname, 'temp');

// Ensure directories exist
[UPLOAD_DIR, TEMP_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Session storage (in production, use Redis or database)
const sessions = new Map();

// Multer config for file uploads
const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}-${file.originalname}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/html' || file.originalname.endsWith('.html')) {
      cb(null, true);
    } else {
      cb(new Error('Only HTML files allowed'));
    }
  }
});

// ============== CORE CODE EXTRACTOR CLASS ==============

class CodeExtractor {
  constructor(options = {}) {
    this.reset();
    this.options = {
      trackAllGlobals: options.trackAllGlobals || false,
      allowedGlobals: options.allowedGlobals || null, // null = track all
      customDescriptions: options.descriptions || {},
      dbPatterns: options.dbPatterns || [
        { name: 'firebase', regex: /db\.ref\(['"]([^'"]+)['"]\)/g },
        { name: 'fetch', regex: /fetch\(['"]([^'"]+)['"]\)/g },
        { name: 'axios', regex: /axios\.(get|post|put|delete)\(['"]([^'"]+)['"]\)/g }
      ]
    };
  }

  reset() {
    this.index = {
      functions: {},
      eventHandlers: {},
      domElements: {},
      globals: {},
      styles: {},
      dependencies: {},
      frameworks: [],
      fileName: null,
      indexedAt: null
    };
    this.rawContent = null;
    this.filePath = null;
  }

  detectFrameworks(script) {
    const frameworks = [];
    const indicators = {
      'firebase': ['db.ref', 'firebase.', 'firestore'],
      'react': ['React.', 'createElement', 'useState', 'useEffect'],
      'vue': ['Vue.', 'createApp', 'v-'],
      'jquery': ['$.', 'jQuery'],
      'axios': ['axios'],
      'fetch': ['fetch(']
    };
    
    for (const [fw, patterns] of Object.entries(indicators)) {
      if (patterns.some(p => script.includes(p))) {
        frameworks.push(fw);
      }
    }
    return frameworks;
  }

  indexFile(filepath) {
    this.filePath = filepath;
    this.rawContent = fs.readFileSync(filepath, 'utf8');
    const content = this.rawContent;

    // Extract all script content (inline + external)
    let script = this.extractAllScripts(content, path.dirname(filepath));
    
    this.index.fileName = path.basename(filepath);
    this.index.indexedAt = new Date().toISOString();
    this.index.frameworks = this.detectFrameworks(script);

    this.indexFunctions(script);
    this.indexEventHandlers(content);
    this.indexDOMElements(content);
    this.indexGlobals(script);
    this.indexStyles(content);
    this.buildDependencies();

    return this.getStats();
  }

  extractAllScripts(html, baseDir) {
    let combinedScript = '';
    
    // Inline scripts
    const inlineRegex = /<script>([\s\S]*?)<\/script>/g;
    let match;
    while ((match = inlineRegex.exec(html)) !== null) {
      combinedScript += match[1] + '\n';
    }
    
    // External scripts
    const srcRegex = /<script[^>]+src=["']([^"']+)["']/g;
    while ((match = srcRegex.exec(html)) !== null) {
      const scriptPath = path.resolve(baseDir, match[1]);
      if (fs.existsSync(scriptPath)) {
        combinedScript += fs.readFileSync(scriptPath, 'utf8') + '\n';
      }
    }
    
    return combinedScript;
  }

  indexFunctions(script, lines) {
    const funcRegex = /(?:async\s+)?function\s+(\w+)\s*\([^)]*\)\s*{/g;
    let match;

    while ((match = funcRegex.exec(script)) !== null) {
      const funcName = match[1];
      const startPos = match.index;
      const body = this.extractFunctionBody(script, startPos);
      const lineNum = script.substring(0, startPos).split('\n').length;

      this.index.functions[funcName] = {
        line: lineNum,
        body: body,
        calls: this.extractFunctionCalls(body),
        domAccess: this.extractDOMAccess(body),
        dbAccess: this.extractDBAccess(body),
        description: this.generateDescription(funcName, body),
        snippet: this.extractSnippet(script, startPos, body)
      };
    }
  }

  extractFunctionBody(script, startPos) {
    let braceCount = 0;
    let inFunction = false;
    let body = '';

    for (let i = startPos; i < script.length; i++) {
      const char = script[i];
      if (char === '{') {
        braceCount++;
        inFunction = true;
      }
      if (inFunction) body += char;
      if (char === '}') {
        braceCount--;
        if (braceCount === 0) break;
      }
    }
    return body;
  }

  extractSnippet(script, startPos, body) {
    const funcStart = Math.max(0, startPos - 50);
    const funcEnd = startPos + body.length + 50;
    return script.substring(funcStart, funcEnd);
  }

  extractFunctionCalls(code) {
    const calls = [];
    const regex = /(\w+)\s*\(/g;
    let match;
    const keywords = ['if', 'for', 'while', 'switch', 'return', 'console', 'Object', 'Array', 'Math', 'JSON', 'Date', 'parseInt', 'parseFloat'];

    while ((match = regex.exec(code)) !== null) {
      const funcName = match[1];
      if (!keywords.includes(funcName)) {
        calls.push(funcName);
      }
    }
    return [...new Set(calls)];
  }

  extractDOMAccess(code) {
    const elements = [];
    const regex = /getElementById\(['"]([^'"]+)['"]\)/g;
    let match;
    while ((match = regex.exec(code)) !== null) {
      elements.push(match[1]);
    }
    return [...new Set(elements)];
  }

  extractDBAccess(code) {
    const paths = [];
    
    for (const pattern of this.options.dbPatterns) {
      const regex = new RegExp(pattern.regex.source, 'g');
      let match;
      while ((match = regex.exec(code)) !== null) {
        paths.push(`[${pattern.name}] ${match[1] || match[2] || match[0]}`);
      }
    }
    
    return [...new Set(paths)];
  }

  generateDescription(funcName, body) {
    // 1. Check custom descriptions
    if (this.options.customDescriptions[funcName]) {
      return this.options.customDescriptions[funcName];
    }
    
    // 2. Infer from code patterns (generic)
    return this.inferDescription(funcName, body);
  }

  inferDescription(funcName, body) {
    // Generic patterns that work for any project
    const patterns = [
      { regex: /db\.ref|collection\(|mongodb|mongoose/i, desc: 'Database operation' },
      { regex: /fetch\(|axios|http|get\(|post\(/i, desc: 'HTTP/API request' },
      { regex: /getElementById|querySelector|innerHTML/i, desc: 'DOM manipulation' },
      { regex: /addEventListener|onclick|onchange/i, desc: 'Event handling' },
      { regex: /createElement|appendChild|removeChild/i, desc: 'DOM element creation' },
      { regex: /localStorage|sessionStorage|cookie/i, desc: 'Storage operation' },
      { regex: /setTimeout|setInterval|requestAnimationFrame/i, desc: 'Timer/Animation' },
      { regex: /JSON\.(parse|stringify)/i, desc: 'Data serialization' },
      { regex: /map|filter|reduce|forEach/i, desc: 'Array manipulation' },
      { regex: /classList|style\.|cssText/i, desc: 'CSS/styling' }
    ];

    for (const pattern of patterns) {
      if (pattern.regex.test(body)) return pattern.desc;
    }
    
    // Naming convention heuristics
    if (funcName.startsWith('get') || funcName.startsWith('fetch')) return 'Data retrieval';
    if (funcName.startsWith('set') || funcName.startsWith('update')) return 'Data update';
    if (funcName.startsWith('create') || funcName.startsWith('init')) return 'Initialization';
    if (funcName.startsWith('handle') || funcName.startsWith('on')) return 'Event handler';
    if (funcName.startsWith('render') || funcName.startsWith('draw')) return 'Rendering';
    if (funcName.startsWith('validate') || funcName.startsWith('check')) return 'Validation';
    if (funcName.startsWith('format') || funcName.startsWith('parse')) return 'Data transformation';
    
    return 'Utility function';
  }

  inferDescription(funcName, body) {
    if (body.includes('db.ref') && body.includes('.push(')) return 'Creates new database entry';
    if (body.includes('db.ref') && body.includes('.update(')) return 'Updates database entry';
    if (body.includes('db.ref') && body.includes('.remove(')) return 'Deletes database entry';
    if (body.includes('getElementById')) return 'DOM manipulation function';
    if (body.includes('classList')) return 'UI state management';
    if (body.includes('addEventListener')) return 'Event handler setup';
    return 'Helper function';
  }

  indexEventHandlers(content) {
    const onclickRegex = /onclick=["']([^"']+)["']/g;
    let match;

    while ((match = onclickRegex.exec(content)) !== null) {
      const handler = match[1];
      const context = content.substring(Math.max(0, match.index - 100), match.index + 100);

      if (!this.index.eventHandlers[handler]) {
        this.index.eventHandlers[handler] = [];
      }
      this.index.eventHandlers[handler].push({
        type: 'onclick',
        context: this.extractElementContext(context)
      });
    }
  }

  extractElementContext(html) {
    const buttonMatch = html.match(/<button[^>]*>/);
    const divMatch = html.match(/<div[^>]*>/);
    return buttonMatch ? buttonMatch[0] : (divMatch ? divMatch[0] : 'unknown');
  }

  indexDOMElements(content) {
    const idRegex = /id=["']([^"']+)["']/g;
    let match;

    while ((match = idRegex.exec(content)) !== null) {
      const id = match[1];
      const context = content.substring(match.index, Math.min(content.length, match.index + 200));
      const tagMatch = context.match(/<(\w+)/);

      this.index.domElements[id] = {
        tag: tagMatch ? tagMatch[1] : 'unknown',
        purpose: this.inferElementPurpose(id, context)
      };
    }
  }

  inferElementPurpose(id, context) {
    if (id.startsWith('input-')) return 'Form input field';
    if (id.startsWith('btn-')) return 'Button';
    if (id.startsWith('tab')) return 'Tab navigation';
    if (id.includes('modal')) return 'Modal dialog';
    if (id.includes('popup')) return 'Popup overlay';
    if (id.includes('carousel')) return 'Image carousel';
    if (id.includes('thumbnail')) return 'Image thumbnail';
    if (id.includes('upload')) return 'File upload';
    if (id.includes('progress')) return 'Upload progress indicator';
    return 'UI element';
  }

  indexGlobals(script) {
    const globalRegex = /(?:let|const|var)\s+(\w+)\s*=/g;
    let match;
    const builtIns = ['console', 'document', 'window', 'Math', 'Date', 'Array', 'Object', 'JSON'];

    while ((match = globalRegex.exec(script)) !== null) {
      const varName = match[1];
      
      // Skip if built-in or filtered out
      if (builtIns.includes(varName)) continue;
      
      if (this.options.trackAllGlobals || 
          (this.options.allowedGlobals && this.options.allowedGlobals.includes(varName)) ||
          (!this.options.allowedGlobals && !varName.startsWith('_'))) {
        
        this.index.globals[varName] = {
          type: 'Variable',
          usage: 'Global scope'
        };
      }
    }
  }

  inferGlobalType(varName) {
    if (varName === 'firebaseConfig') return 'Object - Firebase configuration';
    if (varName === 'db') return 'Firebase Database instance';
    if (varName === 'auth') return 'Firebase Auth instance';
    if (varName === 'currentDay') return 'String - Active day tab (Sat/Sun/Mon)';
    if (varName === 'allEvents') return 'Object - All timeline events from Firebase';
    if (varName === 'currentEventId') return 'String - Currently viewed event ID';
    if (varName === 'currentSlide') return 'Number - Active carousel slide index';
    return 'Unknown';
  }

  indexStyles(content) {
    const styleMatch = content.match(/<style>([\s\S]*?)<\/style>/);
    if (!styleMatch) return;

    const styles = styleMatch[1];
    const classRegex = /\.([a-zA-Z-_]+)\s*{/g;
    let match;

    while ((match = classRegex.exec(styles)) !== null) {
      const className = match[1];
      this.index.styles[className] = {
        purpose: this.inferStylePurpose(className)
      };
    }
  }

  inferStylePurpose(className) {
    if (className.includes('popup')) return 'Popup modal styling';
    if (className.includes('carousel')) return 'Image carousel styling';
    if (className.includes('thumbnail')) return 'Thumbnail grid styling';
    if (className.includes('progress')) return 'Upload progress bar';
    if (className.includes('admin')) return 'Admin-only UI element';
    if (className.includes('timeline')) return 'Timeline visualization';
    if (className.includes('tab')) return 'Tab navigation';
    return 'UI styling';
  }

  buildDependencies() {
    for (const [funcName, funcData] of Object.entries(this.index.functions)) {
      const deps = new Set();

      funcData.calls.forEach(call => {
        if (this.index.functions[call]) deps.add(call);
      });

      funcData.domAccess.forEach(elem => deps.add(`DOM:${elem}`));
      funcData.dbAccess.forEach(path => deps.add(`DB:${path}`));

      this.index.dependencies[funcName] = Array.from(deps);
    }
  }

  getStats() {
    return {
      fileName: this.index.fileName,
      functions: Object.keys(this.index.functions).length,
      eventHandlers: Object.keys(this.index.eventHandlers).length,
      domElements: Object.keys(this.index.domElements).length,
      globals: Object.keys(this.index.globals).length,
      styles: Object.keys(this.index.styles).length,
      indexedAt: this.index.indexedAt
    };
  }

  extract(query, options = {}) {
    const { includeDependencies = true, maxDepth = 3 } = options;

    // Check direct function name match
    if (this.index.functions[query]) {
      return {
        type: 'function',
        query,
        results: [this.extractFunctionData(query, includeDependencies, maxDepth)]
      };
    }

    // Search by keywords
    return this.extractByKeywords(query, includeDependencies, maxDepth);
  }

  extractFunctionData(funcName, includeDeps = true, maxDepth = 3, visited = new Set(), depth = 0) {
    if (visited.has(funcName) || depth > maxDepth || !this.index.functions[funcName]) {
      return null;
    }

    visited.add(funcName);
    const func = this.index.functions[funcName];

    const result = {
      name: funcName,
      line: func.line,
      description: func.description,
      body: func.body,
      dependencies: [],
      domAccess: func.domAccess,
      dbAccess: func.dbAccess
    };

    if (includeDeps) {
      const deps = this.index.dependencies[funcName] || [];
      for (const dep of deps) {
        if (!dep.startsWith('DOM:') && !dep.startsWith('DB:')) {
          const child = this.extractFunctionData(dep, true, maxDepth, visited, depth + 1);
          if (child) result.dependencies.push(child);
        }
      }
    }

    return result;
  }

  extractByKeywords(query, includeDeps, maxDepth) {
    const keywords = query.toLowerCase().split(/\s+/);
    const matches = [];

    for (const [funcName, funcData] of Object.entries(this.index.functions)) {
      let score = 0;
      const searchText = (funcName + ' ' + funcData.description + ' ' + funcData.body).toLowerCase();

      keywords.forEach(keyword => {
        if (searchText.includes(keyword)) score++;
      });

      if (score > 0) {
        matches.push({ funcName, score, funcData });
      }
    }

    matches.sort((a, b) => b.score - a.score);

    const topMatches = matches.slice(0, 5);
    const results = topMatches.map(m => this.extractFunctionData(m.funcName, includeDeps, maxDepth));

    return {
      type: 'search',
      query,
      keywords,
      totalMatches: matches.length,
      results: results.filter(r => r !== null)
    };
  }

  generateKnowledgeBase() {
    let kb = `# Code Knowledge Base - ${this.index.fileName}\n\n`;
    kb += `Generated: ${new Date().toLocaleString()}\n\n`;

    // Stats
    kb += `## Statistics\n`;
    kb += `- Functions: ${Object.keys(this.index.functions).length}\n`;
    kb += `- DOM Elements: ${Object.keys(this.index.domElements).length}\n`;
    kb += `- Event Handlers: ${Object.keys(this.index.eventHandlers).length}\n\n`;

    // Global State
    kb += `## Global State\n`;
    for (const [varName, data] of Object.entries(this.index.globals)) {
      kb += `- **${varName}**: ${data.type}\n`;
    }

    // Functions
    kb += `\n## Functions Reference\n\n`;
    for (const [funcName, funcData] of Object.entries(this.index.functions)) {
      kb += `### ${funcName}\n`;
      kb += `${funcData.description}\n\n`;
      kb += `- Line: ${funcData.line}\n`;
      if (funcData.domAccess.length) kb += `- DOM Access: ${funcData.domAccess.join(', ')}\n`;
      if (funcData.dbAccess.length) kb += `- DB Access: ${funcData.dbAccess.join(', ')}\n`;
      if (funcData.calls.length) kb += `- Calls: ${funcData.calls.filter(c => this.index.functions[c]).join(', ')}\n`;
      kb += '\n';
    }

    return kb;
  }

  formatExtractedCode(extractionResult) {
    let output = `// =====================================================================\n`;
    output += `// EXTRACTED CODE: ${extractionResult.query}\n`;
    output += `// Type: ${extractionResult.type}\n`;
    output += `// =====================================================================\n\n`;

    const formatFunction = (fn, indent = 0) => {
      const prefix = '  '.repeat(indent);
      let str = `${prefix}// -----------------------------------------------------------------\n`;
      str += `${prefix}// Function: ${fn.name} (Line ${fn.line})\n`;
      str += `${prefix}// ${fn.description}\n`;
      str += `${prefix}// -----------------------------------------------------------------\n`;
      str += `${fn.body.split('\n').map(line => prefix + line).join('\n')}\n\n`;

      if (fn.dependencies && fn.dependencies.length > 0) {
        str += `${prefix}// Dependencies of ${fn.name}:\n`;
        fn.dependencies.forEach(dep => {
          str += formatFunction(dep, indent + 1);
        });
      }

      return str;
    };

    extractionResult.results.forEach(fn => {
      output += formatFunction(fn);
    });

    return output;
  }
}

// ============== EXPRESS APP ==============

const app = express();
app.use(express.json());
app.use(express.static('public'));

// HTML Frontend
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Smart Code Extractor</title>
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
        color: #e2e8f0;
        min-height: 100vh;
        padding: 20px;
      }
      
      .container {
        max-width: 1200px;
        margin: 0 auto;
      }
      
      header {
        text-align: center;
        margin-bottom: 40px;
        padding: 20px;
      }
      
      h1 {
        font-size: 2.5rem;
        background: linear-gradient(90deg, #3b82f6, #8b5cf6);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        margin-bottom: 10px;
      }
      
      .subtitle {
        color: #64748b;
        font-size: 1.1rem;
      }
      
      .steps {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 30px;
        margin-bottom: 30px;
      }
      
      @media (max-width: 768px) {
        .steps {
          grid-template-columns: 1fr;
        }
      }
      
      .step {
        background: rgba(30, 41, 59, 0.7);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 16px;
        padding: 30px;
        transition: all 0.3s ease;
      }
      
      .step.active {
        border-color: #3b82f6;
        box-shadow: 0 0 30px rgba(59, 130, 246, 0.2);
      }
      
      .step-number {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        background: #3b82f6;
        color: white;
        border-radius: 50%;
        font-weight: bold;
        margin-right: 10px;
        font-size: 0.9rem;
      }
      
      .step-title {
        font-size: 1.3rem;
        color: #f8fafc;
        margin-bottom: 20px;
        display: flex;
        align-items: center;
      }
      
      .upload-area {
        border: 2px dashed rgba(59, 130, 246, 0.3);
        border-radius: 12px;
        padding: 40px;
        text-align: center;
        cursor: pointer;
        transition: all 0.3s ease;
        background: rgba(15, 23, 42, 0.5);
      }
      
      .upload-area:hover {
        border-color: #3b82f6;
        background: rgba(59, 130, 246, 0.1);
      }
      
      .upload-area.dragover {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.1);
      }
      
      .upload-icon {
        font-size: 3rem;
        margin-bottom: 10px;
        opacity: 0.7;
      }
      
      input[type="file"] {
        display: none;
      }
      
      .file-info {
        margin-top: 15px;
        padding: 15px;
        background: rgba(16, 185, 129, 0.1);
        border-left: 4px solid #10b981;
        border-radius: 6px;
        display: none;
      }
      
      .file-info.show {
        display: block;
      }
      
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 15px;
        margin-top: 20px;
      }
      
      .stat-card {
        background: rgba(15, 23, 42, 0.6);
        padding: 15px;
        border-radius: 8px;
        text-align: center;
        border: 1px solid rgba(255, 255, 255, 0.05);
      }
      
      .stat-value {
        font-size: 1.8rem;
        font-weight: bold;
        color: #3b82f6;
      }
      
      .stat-label {
        font-size: 0.85rem;
        color: #64748b;
        margin-top: 5px;
      }
      
      .search-box {
        position: relative;
        margin-bottom: 20px;
      }
      
      .search-input {
        width: 100%;
        padding: 15px 20px;
        font-size: 1rem;
        background: rgba(15, 23, 42, 0.8);
        border: 2px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        color: #e2e8f0;
        transition: all 0.3s;
      }
      
      .search-input:focus {
        outline: none;
        border-color: #3b82f6;
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
      }
      
      .search-input:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      
      .suggestions {
        position: absolute;
        top: 100%;
        left: 0;
        right: 0;
        background: #1e293b;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        margin-top: 5px;
        max-height: 200px;
        overflow-y: auto;
        display: none;
        z-index: 100;
      }
      
      .suggestion-item {
        padding: 12px 15px;
        cursor: pointer;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        transition: background 0.2s;
      }
      
      .suggestion-item:hover {
        background: rgba(59, 130, 246, 0.2);
      }
      
      .suggestion-name {
        color: #fbbf24;
        font-family: monospace;
        font-size: 0.9rem;
      }
      
      .suggestion-desc {
        color: #64748b;
        font-size: 0.8rem;
        margin-top: 3px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      
      .results-area {
        margin-top: 20px;
      }
      
      .results-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
      }
      
      .code-textarea {
        width: 100%;
        min-height: 400px;
        background: #0f172a;
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        padding: 20px;
        font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
        font-size: 0.9rem;
        line-height: 1.6;
        resize: vertical;
      }
      
      .btn {
        padding: 10px 20px;
        border: none;
        border-radius: 8px;
        cursor: pointer;
        font-size: 0.95rem;
        transition: all 0.3s;
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      
      .btn-primary {
        background: linear-gradient(90deg, #3b82f6, #8b5cf6);
        color: white;
      }
      
      .btn-primary:hover {
        transform: translateY(-2px);
        box-shadow: 0 5px 20px rgba(59, 130, 246, 0.4);
      }
      
      .btn-secondary {
        background: rgba(255, 255, 255, 0.1);
        color: #e2e8f0;
      }
      
      .btn-secondary:hover {
        background: rgba(255, 255, 255, 0.2);
      }
      
      .btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
        transform: none;
      }
      
      .toast {
        position: fixed;
        bottom: 30px;
        right: 30px;
        background: #10b981;
        color: white;
        padding: 15px 25px;
        border-radius: 10px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.3);
        display: none;
        animation: slideIn 0.3s ease;
        z-index: 1000;
      }
      
      @keyframes slideIn {
        from {
          transform: translateX(400px);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
      
      .loading {
        display: inline-block;
        width: 20px;
        height: 20px;
        border: 3px solid rgba(255,255,255,.3);
        border-radius: 50%;
        border-top-color: white;
        animation: spin 1s ease-in-out infinite;
      }
      
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      
      .badge {
        display: inline-block;
        padding: 4px 8px;
        background: rgba(59, 130, 246, 0.2);
        color: #3b82f6;
        border-radius: 4px;
        font-size: 0.75rem;
        margin-left: 10px;
      }
      
      .tabs {
        display: flex;
        gap: 10px;
        margin-bottom: 20px;
      }
      
      .tab {
        padding: 8px 16px;
        background: rgba(255, 255, 255, 0.05);
        border: none;
        color: #64748b;
        cursor: pointer;
        border-radius: 6px;
        transition: all 0.3s;
      }
      
      .tab.active {
        background: rgba(59, 130, 246, 0.2);
        color: #3b82f6;
      }
      
      .hidden {
        display: none !important;
      }
    </style>
</head>
<body>
    <div class="container">
      <header>
        <h1>Smart Code Extractor</h1>
        <p class="subtitle">Intelligent code analysis and extraction tool for Dalat Timeline App</p>
      </header>

      <div class="steps">
        <!-- Step 1: Upload -->
        <div class="step" id="step1">
          <div class="step-title">
            <span class="step-number">1</span>
            Upload HTML File
          </div>
          
          <div class="upload-area" id="uploadArea">
            <div class="upload-icon">📄</div>
            <p>Drop your HTML file here or click to browse</p>
            <p style="font-size: 0.9rem; color: #64748b; margin-top: 10px;">
              Supports: .html, .htm (max 10MB)
            </p>
            <input type="file" id="fileInput" accept=".html,.htm">
          </div>
          
          <div class="file-info" id="fileInfo">
            <strong>✓ File indexed successfully</strong>
            <div id="fileName" style="margin-top: 5px; color: #94a3b8;"></div>
          </div>
          
          <div class="stats-grid" id="statsGrid" style="display: none;">
            <div class="stat-card">
              <div class="stat-value" id="statFuncs">0</div>
              <div class="stat-label">Functions</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" id="statDOM">0</div>
              <div class="stat-label">DOM Elements</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" id="statEvents">0</div>
              <div class="stat-label">Events</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" id="statGlobals">0</div>
              <div class="stat-label">Globals</div>
            </div>
          </div>
        </div>

        <!-- Step 2: Search -->
        <div class="step" id="step2">
          <div class="step-title">
            <span class="step-number">2</span>
            Extract Code
            <span class="badge" id="statusBadge" style="display: none;">Ready</span>
          </div>
          
          <div class="search-box">
            <input 
              type="text" 
              class="search-input" 
              id="searchInput" 
              placeholder="Search by function name or keywords (e.g., 'upload images bug')..."
              disabled
            >
            <div class="suggestions" id="suggestions"></div>
          </div>
          
          <div class="tabs">
            <button class="tab active" data-tab="code">Extracted Code</button>
            <button class="tab" data-tab="kb">Knowledge Base</button>
            <button class="tab" data-tab="functions">All Functions</button>
          </div>
          
          <div id="tab-code" class="tab-content">
            <div class="results-header">
              <span style="color: #64748b; font-size: 0.9rem;">
                Results will appear below with dependencies
              </span>
              <button class="btn btn-secondary" id="copyBtn" disabled>
                📋 Copy to Clipboard
              </button>
            </div>
            <textarea class="code-textarea" id="resultArea" readonly placeholder="Select a function or search to see extracted code with dependencies..."></textarea>
          </div>
          
          <div id="tab-kb" class="tab-content hidden">
            <div class="results-header">
              <span style="color: #64748b; font-size: 0.9rem;">
                Auto-generated documentation
              </span>
              <button class="btn btn-secondary" id="downloadKbBtn">
                ⬇ Download Markdown
              </button>
            </div>
            <textarea class="code-textarea" id="kbArea" readonly style="white-space: pre-wrap;"></textarea>
          </div>
          
          <div id="tab-functions" class="tab-content hidden">
            <div class="results-header">
              <span style="color: #64748b; font-size: 0.9rem;">
                Click any function to extract it
              </span>
            </div>
            <div id="functionsList" style="background: #0f172a; border-radius: 10px; padding: 20px; max-height: 400px; overflow-y: auto;">
              <p style="color: #64748b; text-align: center;">Upload a file to see functions</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="toast" id="toast">Copied to clipboard!</div>

    <script>
      const uploadArea = document.getElementById('uploadArea');
      const fileInput = document.getElementById('fileInput');
      const searchInput = document.getElementById('searchInput');
      const suggestions = document.getElementById('suggestions');
      const resultArea = document.getElementById('resultArea');
      const kbArea = document.getElementById('kbArea');
      let currentSession = null;
      let allFunctions = [];

      // Drag & drop
      uploadArea.addEventListener('click', () => fileInput.click());
      
      uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
      });
      
      uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
      });
      
      uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length) handleFile(files[0]);
      });
      
      fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) handleFile(e.target.files[0]);
      });

      async function handleFile(file) {
        const formData = new FormData();
        formData.append('html', file);
        
        uploadArea.innerHTML = '<div class="loading"></div><p style="margin-top: 10px;">Indexing...</p>';
        
        try {
          const res = await fetch('/upload', { method: 'POST', body: formData });
          const data = await res.json();
          
          if (data.success) {
            currentSession = data.sessionId;
            document.getElementById('fileName').textContent = file.name;
            document.getElementById('fileInfo').classList.add('show');
            document.getElementById('statsGrid').style.display = 'grid';
            document.getElementById('statFuncs').textContent = data.stats.functions;
            document.getElementById('statDOM').textContent = data.stats.domElements;
            document.getElementById('statEvents').textContent = data.stats.eventHandlers;
            document.getElementById('statGlobals').textContent = data.stats.globals;
            
            searchInput.disabled = false;
            document.getElementById('copyBtn').disabled = false;
            document.getElementById('statusBadge').style.display = 'inline-block';
            document.getElementById('step2').classList.add('active');
            document.getElementById('step1').classList.remove('active');
            
            uploadArea.innerHTML = '<div style="font-size: 3rem;">✅</div><p>File indexed!</p><p style="font-size: 0.8rem; color: #64748b; margin-top: 10px;">Click to upload another file</p>';
            
            await loadFunctions();
            await loadKnowledgeBase();
          }
        } catch (err) {
          alert('Error: ' + err.message);
          uploadArea.innerHTML = '<div style="font-size: 3rem;">❌</div><p>Upload failed</p>';
        }
      }

      async function loadFunctions() {
        const res = await fetch('/functions?session=' + currentSession);
        const data = await res.json();
        allFunctions = data.functions;
        
        const list = document.getElementById('functionsList');
        if (allFunctions.length === 0) {
          list.innerHTML = '<p style="color: #64748b; text-align: center;">No functions found</p>';
          return;
        }
        
        list.innerHTML = allFunctions.map(fn => \`
          <div class="suggestion-item" onclick="searchFor('\${fn.name}')" style="border-bottom: 1px solid rgba(255,255,255,0.05);">
            <div class="suggestion-name">\${fn.name}()</div>
            <div class="suggestion-desc">\${fn.description}</div>
          </div>
        \`).join('');
      }

      async function loadKnowledgeBase() {
        const res = await fetch('/kb?session=' + currentSession);
        const data = await res.json();
        kbArea.value = data.content;
      }

      // Search with debounce
      let debounceTimer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        const query = e.target.value.trim();
        
        if (!query) {
          suggestions.style.display = 'none';
          return;
        }
        
        debounceTimer = setTimeout(() => performSearch(query), 300);
        
        // Show suggestions
        const matches = allFunctions.filter(f => 
          f.name.toLowerCase().includes(query.toLowerCase())
        ).slice(0, 5);
        
        if (matches.length > 0) {
          suggestions.innerHTML = matches.map(f => \`
            <div class="suggestion-item" onclick="selectSuggestion('\${f.name}')">
              <div class="suggestion-name">\${f.name}()</div>
              <div class="suggestion-desc">\${f.description}</div>
            </div>
          \`).join('');
          suggestions.style.display = 'block';
        } else {
          suggestions.style.display = 'none';
        }
      });

      async function performSearch(query) {
        if (!query || !currentSession) return;
        
        resultArea.value = '// Searching...';
        suggestions.style.display = 'none';
        
        try {
          const res = await fetch('/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session: currentSession, query })
          });
          const data = await res.json();
          resultArea.value = data.code;
          switchTab('code');
        } catch (err) {
          resultArea.value = '// Error: ' + err.message;
        }
      }

      function selectSuggestion(name) {
        searchInput.value = name;
        suggestions.style.display = 'none';
        performSearch(name);
      }

      function searchFor(name) {
        searchInput.value = name;
        performSearch(name);
        switchTab('code');
      }

      // Tabs
      document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
          document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
          tab.classList.add('active');
          switchTab(tab.dataset.tab);
        });
      });

      function switchTab(tab) {
        document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
        document.getElementById('tab-' + tab).classList.remove('hidden');
      }

      // Copy button
      document.getElementById('copyBtn').addEventListener('click', () => {
        resultArea.select();
        document.execCommand('copy');
        const toast = document.getElementById('toast');
        toast.style.display = 'block';
        setTimeout(() => toast.style.display = 'none', 3000);
      });

      // Download KB
      document.getElementById('downloadKbBtn').addEventListener('click', () => {
        const blob = new Blob([kbArea.value], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'KNOWLEDGE_BASE.md';
        a.click();
      });

      // Close suggestions when clicking outside
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box')) {
          suggestions.style.display = 'none';
        }
      });
    </script>
</body>
</html>
  `);
});

// ============== API ROUTES ==============

// Upload and index file
app.post('/upload', upload.single('html'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const sessionId = uuidv4();
    const extractor = new CodeExtractor();
    const stats = extractor.indexFile(req.file.path);

    // Store in session
    sessions.set(sessionId, {
      extractor,
      filePath: req.file.path,
      createdAt: new Date()
    });

    // Schedule cleanup after 1 hour
    setTimeout(() => {
      const session = sessions.get(sessionId);
      if (session) {
        if (fs.existsSync(session.filePath)) fs.unlinkSync(session.filePath);
        sessions.delete(sessionId);
      }
    }, 60 * 60 * 1000);

    res.json({
      success: true,
      sessionId,
      stats
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search/extract code
app.post('/search', express.json(), (req, res) => {
  const { session, query } = req.body;
  const sessionData = sessions.get(session);

  if (!sessionData) {
    return res.status(404).json({ error: 'Session not found or expired' });
  }

  try {
    const result = sessionData.extractor.extract(query, {
      includeDependencies: true,
      maxDepth: 3
    });

    const formatted = sessionData.extractor.formatExtractedCode(result);

    res.json({
      success: true,
      result,
      code: formatted
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all functions
app.get('/functions', (req, res) => {
  const session = sessions.get(req.query.session);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const functions = Object.entries(session.extractor.index.functions).map(([name, data]) => ({
    name,
    description: data.description,
    line: data.line
  }));

  res.json({ functions });
});

// Get knowledge base
app.get('/kb', (req, res) => {
  const session = sessions.get(req.query.session);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const kb = session.extractor.generateKnowledgeBase();
  res.json({ content: kb });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', sessions: sessions.size });
});

// ============== START SERVER ==============

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║           Smart Code Extractor - Web Edition             ║
╠══════════════════════════════════════════════════════════╣
                                                         
  📡 Server running at: http://localhost:${PORT}          
                                                         
  Install dependencies if needed:                         
    npm install express multer uuid                       
                                                         
  Usage:                                                  
    1. Open browser at http://localhost:${PORT}            
    2. Upload your timeline.html                          
    3. Search for functions or keywords                   
    4. Copy extracted code with dependencies              
                                                         
╚══════════════════════════════════════════════════════════╝
  `);
});

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\nCleaning up...');
  sessions.forEach((session, id) => {
    if (fs.existsSync(session.filePath)) fs.unlinkSync(session.filePath);
  });
  process.exit(0);
});