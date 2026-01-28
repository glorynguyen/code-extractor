# Dalat Timeline App - Code Knowledge Base

Generated: 2026-01-28T06:06:15.700Z

## Global State

- **firebaseConfig**: Object - Firebase configuration
- **db**: Firebase Database instance
- **auth**: Firebase Auth instance
- **currentDay**: String - Active day tab (Sat/Sun/Mon)
- **allEvents**: Object - All timeline events from Firebase
- **currentEventId**: String - Currently viewed event ID
- **currentSlide**: Number - Active carousel slide index

## Functions Reference

### Display & Navigation

**`showDay()`** - Switch between timeline tabs (Sat/Sun/Mon), update active tab styling
  - Calls: renderTimeline

**`renderTimeline()`** - Render events grouped by time, sorted chronologically with timeline UI
  - DOM: timeline-container, empty-state
  - Calls: showEventDetail, openEditModal, deleteEvent

**`showEventDetail()`** - Open popup modal with event details and image carousel
  - DOM: image-popup
  - Calls: updatePopupData

**`updatePopupData()`** - Refresh popup content with current event data from allEvents
  - DOM: popup-title, popup-time, popup-desc, carousel-container, no-images, thumbnail-section
  - Calls: closeImagePopup, processDescription, renderCarousel, renderThumbnails

### Event Management

**`saveEvent()`** - Create new or update existing event in Firebase
  - DOM: edit-id, input-day, input-time, input-title, input-desc
  - DB: trips/dalat/timeline
  - Calls: 

**`deleteEvent()`** - Delete event from Firebase with confirmation
  - Calls: 

**`openAddModal()`** - Show modal for creating new event
  - DOM: modal-title, edit-id, input-time, input-title, input-desc, add-modal
  - Calls: 

**`openEditModal()`** - Show modal for editing existing event with pre-filled data
  - DOM: modal-title, edit-id, input-day, input-time, input-title, input-desc, add-modal
  - Calls: 

**`hideModal()`** - Close event creation/edit modal
  - DOM: add-modal
  - Calls: 

### Image Management

**`uploadImagesDB()`** - Compress and upload images as base64 to Firebase
  - DOM: popup-image-upload, upload-progress, progress-fill, progress-text
  - Calls: compressImage

**`compressImage()`** - Compress image to base64 JPEG (max 800px, 70% quality)
  - Calls: 

**`deleteImage()`** - Remove specific image from event.images array
  - Calls: 

**`renderCarousel()`** - Render image carousel with navigation dots
  - DOM: carousel-images, carousel-dots
  - Calls: openZoom, updatePopupData

**`renderThumbnails()`** - Render thumbnail grid with delete buttons (admin only)
  - DOM: thumbnail-section, thumbnail-grid
  - Calls: deleteImage

**`changeSlide()`** - Navigate carousel slides (prev/next)
  - Calls: updatePopupData

**`openZoom()`** - Open full-screen zoom overlay for image
  - DOM: zoom-overlay, zoom-img
  - Calls: 

### UI Helpers

**`closeImagePopup()`** - Close event detail popup and reset state
  - DOM: image-popup
  - Calls: 

**`processDescription()`** - Parse description text and extract/linkify Google Maps URLs
  - Calls: 

**`toggleAdmin()`** - Toggle admin mode UI (edit/delete buttons)
  - Calls: 

### Authentication

**`login()`** - Trigger Google OAuth login popup
  - Calls: 

**`logout()`** - Sign out and reload page
  - Calls: 

## Key DOM Elements

- **#timeline-container** (div): UI element
- **#add-modal** (div): Modal dialog
- **#image-popup** (div): Popup overlay
- **#carousel-container** (div): Image carousel
- **#thumbnail-grid** (button): Image thumbnail
- **#upload-section** (label): File upload
- **#input-day** (option): Form input field
- **#input-time** (input): Form input field
- **#input-title** (textarea): Form input field
- **#input-desc** (div): Form input field

## Database Structure

Firebase path: `trips/dalat/timeline`

Event object:
```javascript
{
  day: "Sat" | "Sun" | "Mon",
  time: "04:00",
  title: "Activity name",
  desc: "Description with optional map link",
  images: ["base64_jpeg_string", ...] // Optional
}
```

## Common Workflows

### Adding Images to Event
1. User clicks event → `showEventDetail(id)`
2. Selects files → stored in `#popup-image-upload`
3. Clicks upload → `uploadImagesDB()`
4. Each file → `compressImage(file)` → base64
5. Appends to `event.images` array in Firebase
6. Triggers `db.ref().on('value')` → `updatePopupData()`

### Deleting Image
1. Admin mode enabled → thumbnails show delete button
2. Click × → `deleteImage(index)`
3. Removes from array → updates Firebase
4. Triggers re-render via listener

