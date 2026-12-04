# ft_transendance
about ft_transendance 42 team project

## Custom design system (Web minor, 1 point)

TeamRoom uses a shared [Tailwind v4 theme](frontend/src/index.css) with numbered color scales. Primary actions use `bg-brand-500` (`#ff6b35`) with `text-ink-900` and `hover:bg-brand-600`. Use `brand-700` for accent text and focus indicators on light surfaces, `brand-50` for tinted surfaces, and the `ink` scale for neutral backgrounds, borders, and text. The `ocean` and `gold` colors support the TeamRoom identity. Validation and task statuses use Tailwind's red, amber, green, and blue-family scales.

Bricolage Grotesque is the main typeface for interface text. Page headings use a larger, bold scale, and the monospace stack is used for compact metadata such as section labels, table headings, and error codes. The TeamRoom mark uses the brand orange and yellow, and Lucide provides the interface icons. Compact controls such as pagination use 16 px icons. Icon-only actions such as pagination and password visibility have accessible names.

| Reusable component | Where to see it |
| --- | --- |
| `AuthLayout` | Sign in and Register |
| `AuthField` | Sign in and Register |
| `AuthSubmitButton` | Sign in and Reset Password |
| `Divider` | My Tasks and Team Tasks |
| `FilterSelect` | My Tasks and Team Tasks |
| `Pagination` | My Tasks and Team Tasks |
| `TaskTable` | My Tasks and Team Tasks |
| `TaskStatus` | Dashboard and task tables |
| `SidebarLink` | Main navigation and team navigation |
| `NotificationBadge` | Sidebar and conversation list |
| `TeamPageHeader` | Team Overview and Team Members |
| `LegalPage` | Privacy Policy and Terms of Service |

To demonstrate the module, open Sign in and Register, compare My Tasks with Team Tasks, and open the sidebar and chat. Show how the same React components and theme tokens are used on those screens.
