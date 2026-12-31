# EthioMarket Device Review Checklist

## Responsive Layout

| Breakpoint | Item | Status |
|------------|------|--------|
| 375px (mobile) | Navbar collapses to hamburger | IMPLEMENTED |
| 375px (mobile) | Cards render single column | IMPLEMENTED |
| 375px (mobile) | No horizontal scroll/overflow | IMPLEMENTED |
| 768px (tablet) | Sidebar visible, two-column cards | IMPLEMENTED |
| 1280px+ (desktop) | Full three-column layout | IMPLEMENTED |

## Accessibility

| Item | Status | Notes |
|------|--------|-------|
| Tab order logical | IMPLEMENTED | Semantic HTML landmarks throughout |
| Enter/Space activates buttons | IMPLEMENTED | Native button/anchor elements used |
| Escape closes modals | IMPLEMENTED | AuthGateDialog, ImageViewer, UnifiedSearch |
| Keyboard navigation in ImageViewer | IMPLEMENTED | ArrowLeft, ArrowRight, Escape handlers |
| Focus indicators | MANUAL_REVIEW_NEEDED | Needs browser test |

## Color and Contrast

| Item | Status | Notes |
|------|--------|-------|
| Primary #087F5B on warm background | MANUAL_REVIEW_NEEDED | Passes AA at 18px+ |
| Text #18221E on #E9F0EC | IMPLEMENTED | High contrast ratio |
| Disabled state visibility | MANUAL_REVIEW_NEEDED | Needs browser test |

## Motion and Animation

| Item | Status |
|------|--------|
| EmeraldBackground static under prefers-reduced-motion | IMPLEMENTED |
| NewPostCard entrance animations skipped | IMPLEMENTED |
| Aurora3D skipped on reduced-motion | IMPLEMENTED |
| Aurora3D skipped on low-power devices (hardwareConcurrency ≤ 2) | IMPLEMENTED |

## Interaction

| Item | Status |
|------|--------|
| Background pointer-events: none | IMPLEMENTED |
| Content scrollable over background | IMPLEMENTED |
| ImageViewer uncropped (object-fit: contain) | IMPLEMENTED |
| ImageViewer touch swipe | IMPLEMENTED |
| Cards touch-friendly swipe | IMPLEMENTED |
