import { Button } from "@/components/ui/button";
import { useNotifications } from "@/contexts/NotificationContext";
import { Link } from "wouter";
import { Bell, Plus, ArrowRight } from "lucide-react";

interface HeaderProps {
  title: string;
  subtitle?: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
    icon?: "plus" | "arrow" | "none";
  };
  children?: React.ReactNode;
}

export default function Header({ title, subtitle, action, children }: HeaderProps) {
  const { unreadCount } = useNotifications();

  return (
    <header className="sticky top-0 z-30 shrink-0 bg-card border-b border-border pl-14 sm:pl-16 lg:px-8 pr-4 min-h-[68px] py-2 flex items-center">
      <div className="cn-header-inner flex flex-wrap items-center justify-between gap-2 sm:gap-4 w-full min-w-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg sm:text-[21px] font-bold tracking-tight text-foreground break-words leading-snug" data-testid="header-title">
            {title}
          </h1>
          {subtitle && (
            <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 break-words" data-testid="header-subtitle">
              {subtitle}
            </p>
          )}
        </div>
        
        <div className="flex items-center flex-wrap justify-end gap-2 sm:gap-3 min-w-0 max-w-full">
          {/* Notifications */}
          <Link href="/notificaciones">
            <button 
              className="p-1.5 sm:p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors relative"
              data-testid="button-notifications"
              aria-label="Ver notificaciones"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span 
                  className="absolute -top-1 -right-1 bg-destructive text-white text-[10px] w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center font-bold"
                  data-testid="notification-badge"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </Link>

          {/* Additional children */}
          {children}

          {/* Action Button */}
          {action && (() => {
            const iconType = action.icon ?? "plus";
            const buttonInner = (
              <>
                {iconType === "plus" && <Plus className="h-3.5 w-3.5 mr-1.5" />}
                {action.label}
                {iconType === "arrow" && <ArrowRight className="h-3.5 w-3.5 ml-1.5" />}
              </>
            );
            const btnClass = "bg-primary text-primary-foreground hover:bg-primary-dark shadow-sm min-h-11 sm:min-h-9 h-auto whitespace-normal text-xs font-semibold";
            return action.href ? (
              <Link href={action.href}>
                <Button
                  size="sm"
                  className={btnClass}
                  data-testid="header-action-button"
                >
                  {buttonInner}
                </Button>
              </Link>
            ) : (
              <Button
                onClick={action.onClick}
                size="sm"
                className={btnClass}
                data-testid="header-action-button"
              >
                {buttonInner}
              </Button>
            );
          })()}
        </div>
      </div>
    </header>
  );
}
