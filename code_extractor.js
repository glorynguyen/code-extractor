#!/usr/bin/env node

/**
 * Smart Code Extractor for Dalat Timeline App
 * 
 * Usage:
 *   node code_extractor.js index timeline.html          # Create index
 *   node code_extractor.js extract "upload images bug"  # Extract relevant code
 *   node code_extractor.js function uploadImagesDB      # Get specific function
 */

const fs = require('fs');

class CodeExtractor {
    constructor() {
        this.index = {
            functions: {},
            eventHandlers: {},
            domElements: {},
            globals: {},
            styles: {},
            dependencies: {}
        };
    }

    // Parse HTML and build comprehensive index
    indexFile(filepath) {
        console.log(`📑 Indexing ${filepath}...`);
        const content = fs.readFileSync(filepath, 'utf8');
        
        // Extract script section
        const scriptMatch = content.match(/<script>([\s\S]*?)<\/script>/);
        if (!scriptMatch) {
            console.error('❌ No script section found');
            return;
        }
        const script = scriptMatch[1];
        const lines = script.split('\n');

        // Index functions
        this.indexFunctions(script, lines);
        
        // Index event handlers
        this.indexEventHandlers(content);
        
        // Index DOM elements
        this.indexDOMElements(content);
        
        // Index global variables
        this.indexGlobals(script);
        
        // Index styles
        this.indexStyles(content);
        
        // Build dependency graph
        this.buildDependencies();
        
        // Save index
        fs.writeFileSync('code_index.json', JSON.stringify(this.index, null, 2));
        console.log('✅ Index saved to code_index.json');
        this.printStats();
    }

    indexFunctions(script, lines) {
        // Match function declarations
        const funcRegex = /(?:async\s+)?function\s+(\w+)\s*\([^)]*\)\s*{/g;
        let match;
        
        while ((match = funcRegex.exec(script)) !== null) {
            const funcName = match[1];
            const startPos = match.index;
            
            // Find function body
            const body = this.extractFunctionBody(script, startPos);
            const lineNum = script.substring(0, startPos).split('\n').length;
            
            this.index.functions[funcName] = {
                line: lineNum,
                body: body,
                calls: this.extractFunctionCalls(body),
                domAccess: this.extractDOMAccess(body),
                dbAccess: this.extractDBAccess(body),
                description: this.generateDescription(funcName, body)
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

    extractFunctionCalls(code) {
        const calls = [];
        const regex = /(\w+)\s*\(/g;
        let match;
        
        while ((match = regex.exec(code)) !== null) {
            const funcName = match[1];
            // Filter out keywords and common built-ins
            if (!['if', 'for', 'while', 'switch', 'return', 'console', 'Object', 'Array'].includes(funcName)) {
                calls.push(funcName);
            }
        }
        return [...new Set(calls)]; // Remove duplicates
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
        const regex = /db\.ref\(['"]([^'"]+)['"]\)/g;
        let match;
        
        while ((match = regex.exec(code)) !== null) {
            paths.push(match[1]);
        }
        return [...new Set(paths)];
    }

    generateDescription(funcName, body) {
        const descriptions = {
            // Display & Navigation
            'showDay': 'Switch between timeline tabs (Sat/Sun/Mon), update active tab styling',
            'renderTimeline': 'Render events grouped by time, sorted chronologically with timeline UI',
            'showEventDetail': 'Open popup modal with event details and image carousel',
            'updatePopupData': 'Refresh popup content with current event data from allEvents',
            
            // Event Management
            'saveEvent': 'Create new or update existing event in Firebase',
            'deleteEvent': 'Delete event from Firebase with confirmation',
            'openAddModal': 'Show modal for creating new event',
            'openEditModal': 'Show modal for editing existing event with pre-filled data',
            'hideModal': 'Close event creation/edit modal',
            
            // Image Management
            'uploadImagesDB': 'Compress and upload images as base64 to Firebase',
            'compressImage': 'Compress image to base64 JPEG (max 800px, 70% quality)',
            'deleteImage': 'Remove specific image from event.images array',
            'renderCarousel': 'Render image carousel with navigation dots',
            'renderThumbnails': 'Render thumbnail grid with delete buttons (admin only)',
            'changeSlide': 'Navigate carousel slides (prev/next)',
            'openZoom': 'Open full-screen zoom overlay for image',
            
            // UI Helpers
            'closeImagePopup': 'Close event detail popup and reset state',
            'processDescription': 'Parse description text and extract/linkify Google Maps URLs',
            'toggleAdmin': 'Toggle admin mode UI (edit/delete buttons)',
            
            // Auth
            'login': 'Trigger Google OAuth login popup',
            'logout': 'Sign out and reload page'
        };
        
        return descriptions[funcName] || this.inferDescription(funcName, body);
    }

    inferDescription(funcName, body) {
        if (body.includes('db.ref') && body.includes('.push(')) return 'Creates new database entry';
        if (body.includes('db.ref') && body.includes('.update(')) return 'Updates database entry';
        if (body.includes('db.ref') && body.includes('.remove(')) return 'Deletes database entry';
        if (body.includes('getElementById')) return 'DOM manipulation function';
        if (body.includes('classList')) return 'UI state management';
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
        
        while ((match = globalRegex.exec(script)) !== null) {
            const varName = match[1];
            if (['firebaseConfig', 'db', 'auth', 'currentDay', 'allEvents', 'currentEventId', 'currentSlide'].includes(varName)) {
                this.index.globals[varName] = {
                    type: this.inferGlobalType(varName),
                    usage: 'Global state variable'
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
        const classRegex = /\.([a-z-]+)\s*{/g;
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
        // For each function, determine what it depends on
        for (const [funcName, funcData] of Object.entries(this.index.functions)) {
            const deps = new Set();
            
            // Add called functions
            funcData.calls.forEach(call => {
                if (this.index.functions[call]) deps.add(call);
            });
            
            // Add DOM elements
            funcData.domAccess.forEach(elem => deps.add(`DOM:${elem}`));
            
            // Add DB paths
            funcData.dbAccess.forEach(path => deps.add(`DB:${path}`));
            
            this.index.dependencies[funcName] = Array.from(deps);
        }
    }

    printStats() {
        console.log('\n📊 Index Statistics:');
        console.log(`   Functions: ${Object.keys(this.index.functions).length}`);
        console.log(`   Event Handlers: ${Object.keys(this.index.eventHandlers).length}`);
        console.log(`   DOM Elements: ${Object.keys(this.index.domElements).length}`);
        console.log(`   Global Variables: ${Object.keys(this.index.globals).length}`);
        console.log(`   CSS Classes: ${Object.keys(this.index.styles).length}`);
    }

    // Extract relevant code based on bug description or function name
    extract(query) {
        if (!fs.existsSync('code_index.json')) {
            console.error('❌ No index found. Run: node code_extractor.js index <file.html>');
            return;
        }

        this.index = JSON.parse(fs.readFileSync('code_index.json', 'utf8'));
        
        // Check if it's a direct function name query
        if (this.index.functions[query]) {
            return this.extractFunction(query);
        }

        // Otherwise, search by keywords
        return this.extractByKeywords(query);
    }

    extractFunction(funcName, depth = 0, visited = new Set()) {
        if (visited.has(funcName) || depth > 3) return '';
        visited.add(funcName);

        const func = this.index.functions[funcName];
        if (!func) return '';

        let output = `\n${'  '.repeat(depth)}// ${funcName}: ${func.description}\n`;
        output += `${'  '.repeat(depth)}// Line ${func.line}\n`;
        output += func.body + '\n';

        // Include dependencies
        const deps = this.index.dependencies[funcName] || [];
        for (const dep of deps) {
            if (!dep.startsWith('DOM:') && !dep.startsWith('DB:')) {
                output += this.extractFunction(dep, depth + 1, visited);
            }
        }

        return output;
    }

    extractByKeywords(query) {
        const keywords = query.toLowerCase().split(/\s+/);
        const matches = [];

        // Score each function by relevance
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

        // Sort by relevance
        matches.sort((a, b) => b.score - a.score);

        if (matches.length === 0) {
            console.log('❌ No relevant functions found for:', query);
            return '';
        }

        console.log(`\n🔍 Found ${matches.length} relevant function(s):\n`);
        
        let output = `// EXTRACTED CODE FOR: "${query}"\n`;
        output += `// =====================================\n\n`;

        matches.slice(0, 5).forEach(match => {
            console.log(`   ✓ ${match.funcName} (relevance: ${match.score})`);
            output += this.extractFunction(match.funcName);
            output += '\n// -------------------------------------\n';
        });

        return output;
    }

    // Generate knowledge base document
    generateKnowledgeBase() {
        if (!fs.existsSync('code_index.json')) {
            console.error('❌ No index found. Run index command first.');
            return;
        }

        this.index = JSON.parse(fs.readFileSync('code_index.json', 'utf8'));

        let kb = `# Dalat Timeline App - Code Knowledge Base\n\n`;
        kb += `Generated: ${new Date().toISOString()}\n\n`;

        // Global State
        kb += `## Global State\n\n`;
        for (const [varName, data] of Object.entries(this.index.globals)) {
            kb += `- **${varName}**: ${data.type}\n`;
        }

        // Functions by category
        kb += `\n## Functions Reference\n\n`;
        
        const categories = {
            'Display & Navigation': ['showDay', 'renderTimeline', 'showEventDetail', 'updatePopupData'],
            'Event Management': ['saveEvent', 'deleteEvent', 'openAddModal', 'openEditModal', 'hideModal'],
            'Image Management': ['uploadImagesDB', 'compressImage', 'deleteImage', 'renderCarousel', 'renderThumbnails', 'changeSlide', 'openZoom'],
            'UI Helpers': ['closeImagePopup', 'processDescription', 'toggleAdmin'],
            'Authentication': ['login', 'logout']
        };

        for (const [category, funcs] of Object.entries(categories)) {
            kb += `### ${category}\n\n`;
            funcs.forEach(funcName => {
                const func = this.index.functions[funcName];
                if (func) {
                    kb += `**\`${funcName}()\`** - ${func.description}\n`;
                    if (func.domAccess.length > 0) {
                        kb += `  - DOM: ${func.domAccess.join(', ')}\n`;
                    }
                    if (func.dbAccess.length > 0) {
                        kb += `  - DB: ${func.dbAccess.join(', ')}\n`;
                    }
                    if (func.calls.length > 0) {
                        kb += `  - Calls: ${func.calls.filter(c => this.index.functions[c]).join(', ')}\n`;
                    }
                    kb += '\n';
                }
            });
        }

        // DOM Elements
        kb += `## Key DOM Elements\n\n`;
        const importantElements = [
            'timeline-container', 'add-modal', 'image-popup', 
            'carousel-container', 'thumbnail-grid', 'upload-section',
            'input-day', 'input-time', 'input-title', 'input-desc'
        ];
        
        importantElements.forEach(id => {
            const elem = this.index.domElements[id];
            if (elem) {
                kb += `- **#${id}** (${elem.tag}): ${elem.purpose}\n`;
            }
        });

        // Database Structure
        kb += `\n## Database Structure\n\n`;
        kb += `Firebase path: \`trips/dalat/timeline\`\n\n`;
        kb += `Event object:\n`;
        kb += `\`\`\`javascript\n`;
        kb += `{\n`;
        kb += `  day: "Sat" | "Sun" | "Mon",\n`;
        kb += `  time: "04:00",\n`;
        kb += `  title: "Activity name",\n`;
        kb += `  desc: "Description with optional map link",\n`;
        kb += `  images: ["base64_jpeg_string", ...] // Optional\n`;
        kb += `}\n`;
        kb += `\`\`\`\n\n`;

        // Common Workflows
        kb += `## Common Workflows\n\n`;
        kb += `### Adding Images to Event\n`;
        kb += `1. User clicks event → \`showEventDetail(id)\`\n`;
        kb += `2. Selects files → stored in \`#popup-image-upload\`\n`;
        kb += `3. Clicks upload → \`uploadImagesDB()\`\n`;
        kb += `4. Each file → \`compressImage(file)\` → base64\n`;
        kb += `5. Appends to \`event.images\` array in Firebase\n`;
        kb += `6. Triggers \`db.ref().on('value')\` → \`updatePopupData()\`\n\n`;

        kb += `### Deleting Image\n`;
        kb += `1. Admin mode enabled → thumbnails show delete button\n`;
        kb += `2. Click × → \`deleteImage(index)\`\n`;
        kb += `3. Removes from array → updates Firebase\n`;
        kb += `4. Triggers re-render via listener\n\n`;

        fs.writeFileSync('KNOWLEDGE_BASE.md', kb);
        console.log('✅ Knowledge base saved to KNOWLEDGE_BASE.md');
    }
}

// CLI
const args = process.argv.slice(2);
const command = args[0];
const extractor = new CodeExtractor();

switch (command) {
    case 'index':
        if (!args[1]) {
            console.error('Usage: node code_extractor.js index <file.html>');
            process.exit(1);
        }
        extractor.indexFile(args[1]);
        extractor.generateKnowledgeBase();
        break;

    case 'extract':
        if (!args[1]) {
            console.error('Usage: node code_extractor.js extract "<query>"');
            console.error('Examples:');
            console.error('  node code_extractor.js extract "upload images"');
            console.error('  node code_extractor.js extract uploadImagesDB');
            process.exit(1);
        }
        const code = extractor.extract(args.slice(1).join(' '));
        if (code) {
            console.log('\n' + code);
            fs.writeFileSync('extracted_code.js', code);
            console.log('\n💾 Code saved to extracted_code.js');
        }
        break;

    case 'kb':
        extractor.generateKnowledgeBase();
        break;

    default:
        console.log('Dalat Timeline Code Extractor\n');
        console.log('Usage:');
        console.log('  node code_extractor.js index <file.html>      Index the HTML file');
        console.log('  node code_extractor.js extract "<query>"      Extract relevant code');
        console.log('  node code_extractor.js kb                     Generate knowledge base only');
        console.log('\nExamples:');
        console.log('  node code_extractor.js index timeline.html');
        console.log('  node code_extractor.js extract "image upload bug"');
        console.log('  node code_extractor.js extract uploadImagesDB');
}