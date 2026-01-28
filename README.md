# Smart Code Extractor for HTML/JavaScript Projects

A tool that intelligently indexes your HTML/JavaScript code and extracts relevant sections for debugging or LLM context.

## Why Use This?

Instead of feeding an entire 500+ line HTML file to an LLM every time you need help, this tool:

1. **Creates a searchable index** of all functions, DOM elements, and dependencies
2. **Extracts only relevant code** based on bug descriptions or function names
3. **Generates a knowledge base** that LLMs can read to understand your codebase quickly
4. **Includes dependencies automatically** - if function A calls function B, both are extracted

## Installation

```bash
# No installation needed - just Node.js
node code_extractor.js
```

## Quick Start

### 1. Index Your HTML File

```bash
node code_extractor.js index timeline.html
```

This creates two files:
- `code_index.json` - Machine-readable index
- `KNOWLEDGE_BASE.md` - Human/LLM-readable documentation

### 2. Extract Code for Bug Fixing

```bash
# Search by keywords
node code_extractor.js extract "upload images bug"

# Get specific function and its dependencies
node code_extractor.js extract uploadImagesDB

# Search for carousel-related code
node code_extractor.js extract "carousel navigation"
```

Output is saved to `extracted_code.js` and printed to console.

### 3. Use the Knowledge Base

Give the `KNOWLEDGE_BASE.md` file to an LLM instead of the full HTML:

```
User: "I have a bug with image uploads in my timeline app"
LLM: [reads KNOWLEDGE_BASE.md]
LLM: "Based on the knowledge base, image uploads use uploadImagesDB() 
      which calls compressImage(). Let me extract that code..."
User: [runs] node code_extractor.js extract "upload images"
```

## What Gets Indexed?

### Functions
- Function name, line number, and full body
- Which other functions it calls
- Which DOM elements it accesses (by ID)
- Which Firebase paths it reads/writes
- Auto-generated description

### DOM Elements
- All elements with IDs
- Element type (button, div, input, etc.)
- Inferred purpose

### Global Variables
- All global state variables
- Type and usage description

### Dependencies
- Automatic dependency graph
- When you extract a function, dependencies come with it

## Example Workflows

### Debugging Image Upload

```bash
# Extract all image-related code
node code_extractor.js extract "image upload"

# Output shows:
# - uploadImagesDB() [main function]
# - compressImage() [dependency]
# - deleteImage() [related function]
```

### Understanding Carousel

```bash
node code_extractor.js extract "carousel"

# Gets: renderCarousel, changeSlide, and related DOM elements
```

### Getting Specific Function

```bash
node code_extractor.js extract renderTimeline

# Gets: renderTimeline + all functions it calls + DOM elements it uses
```

## Knowledge Base Format

The generated `KNOWLEDGE_BASE.md` includes:

1. **Global State** - All global variables explained
2. **Functions Reference** - Organized by category with descriptions
3. **Key DOM Elements** - Important UI elements
4. **Database Structure** - Firebase schema
5. **Common Workflows** - Step-by-step process flows

## Advanced Usage

### Extract Specific Function with Dependencies

```bash
node code_extractor.js extract uploadImagesDB
```

Output includes:
```javascript
// uploadImagesDB: Compress and upload images as base64 to Firebase
// Line 18
async function uploadImagesDB() {
  // ... function body
}

  // compressImage: [dependency auto-included]
  function compressImage(file) {
    // ...
  }
```

### Search by Multiple Keywords

```bash
node code_extractor.js extract "firebase update images"
```

Matches functions that contain all keywords, sorted by relevance.

### Regenerate Knowledge Base Only

```bash
node code_extractor.js kb
```

Useful if you've manually edited the index but want fresh documentation.

## How It Works

### 1. Indexing Phase
- Parses HTML to extract `<script>` section
- Uses regex to find all function declarations
- Extracts function bodies using brace matching
- Finds all `getElementById()` calls to map DOM access
- Finds all `db.ref()` calls to map Firebase access
- Builds dependency graph

### 2. Extraction Phase
- Scores each function by keyword relevance
- Returns top 5 matches
- Recursively includes dependencies (up to 3 levels deep)
- Deduplicates to avoid showing same code twice

### 3. Knowledge Base Generation
- Categorizes functions by purpose
- Documents global state and DOM structure
- Creates workflow diagrams for common operations
- Produces markdown optimized for LLM reading

## Output Files

| File | Purpose |
|------|---------|
| `code_index.json` | Machine-readable index (don't edit) |
| `KNOWLEDGE_BASE.md` | Human/LLM-readable docs |
| `extracted_code.js` | Code snippets for current query |

## Tips for Best Results

### For Bug Fixing
Use specific keywords:
- ❌ `node code_extractor.js extract "broken"`
- ✅ `node code_extractor.js extract "upload not working"`

### For LLM Context
1. Give LLM the `KNOWLEDGE_BASE.md` first
2. Let it identify relevant functions
3. Then extract specific code sections
4. Much more efficient than full HTML

### For Learning the Codebase
Read `KNOWLEDGE_BASE.md` to understand:
- Overall architecture
- Function responsibilities
- Data flow
- Common patterns

## Customization

Edit `generateDescription()` to add custom function descriptions:

```javascript
generateDescription(funcName, body) {
  const descriptions = {
    'myCustomFunc': 'My custom description here',
    // ...
  };
  return descriptions[funcName] || this.inferDescription(funcName, body);
}
```

## Limitations

- Only works with function declarations (not arrow functions assigned to variables)
- Assumes code is in `<script>` tags
- Firebase-specific DB access detection
- Best for single-file HTML apps

## Future Enhancements

- [ ] Support for multi-file projects
- [ ] React/Vue component extraction
- [ ] Visual dependency graphs
- [ ] Integration with popular LLM tools
- [ ] Watch mode for auto-reindexing

## Example Output

### Knowledge Base Snippet
```markdown
## Image Management

**`uploadImagesDB()`** - Compress and upload images as base64 to Firebase
  - DOM: popup-image-upload
  - Calls: compressImage

**`compressImage()`** - Compress image to base64 JPEG (max 800px, 70% quality)
```

### Extracted Code Snippet
```javascript
// EXTRACTED CODE FOR: "upload images"
// =====================================

// uploadImagesDB: Compress and upload images as base64 to Firebase
// Line 18
async function uploadImagesDB() {
  const files = document.getElementById('popup-image-upload').files;
  // ... rest of function
}

  // compressImage: [dependency]
  function compressImage(file) {
    return new Promise((resolve) => {
      // ... compression logic
    });
  }
```

## Use Cases

1. **Bug Fixing**: Extract only the code related to the bug
2. **Code Review**: Get relevant context for PR reviews
3. **Documentation**: Auto-generate function documentation
4. **Onboarding**: Help new developers understand specific features
5. **LLM Context**: Provide targeted context instead of full codebase
6. **Refactoring**: Understand dependencies before making changes

## Pro Tips

- Re-index after major code changes: `node code_extractor.js index app.html`
- Keep `KNOWLEDGE_BASE.md` in your repo for team reference
- Use git to track changes in knowledge base over time
- Combine with git blame to see who wrote each function

## License

MIT - Feel free to use and modify!