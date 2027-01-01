import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode, Component, ErrorInfo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useMyNurse } from '@/hooks/useApprovedNurse';
import { watchLiveRequests, watchNurseOffers, watchPatientOffers } from '@/lib/emergencyStore';
import { useAuth } from '@/contexts/AuthContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useFirebasePushNotifications } from '@/hooks/useFirebasePushNotifications';
import EmergencyFlashNotification from '@/components/EmergencyFlashNotification';
import CounterOfferFlashNotification, { CounterRole } from '@/components/CounterOfferFlashNotification';

interface CounterFlash {
  offer: Record<string, any>;
  offerId: string;
  requestId: string;
  role: CounterRole;
  counterpartyName: string;
  myCurrentPrice: number;
  theirCounterPrice: number;
  etaMinutes?: number;
}

// Global Error Boundary for the entire notification system
class NotificationSystemErrorBoundary extends Component<
  { children: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; onError?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('NotificationSystem Error:', error, errorInfo);
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      // Reset state after a delay so the component can recover
      setTimeout(() => this.setState({ hasError: false }), 5000);
      return null;
    }
    return this.props.children;
  }
}

interface EmergencyNotification {
  id: string;
  title: string;
  message: string;
  type: 'critical' | 'urgent' | 'info';
  navigateTo: string;
  createdAt: Date;
  // Additional data for InDrive-style notification
  patientName: string;
  patientPhone: string | null;
  city: string | null;
  locationAddress: string | null;
  services: string[];
  urgency: 'critical' | 'within_1_hour' | 'scheduled';
  distance: number | null;
  patientOfferPrice: number | null;
}

interface NotificationContextType {
  pendingNotifications: EmergencyNotification[];
  dismissNotification: (id: string) => void;
  requestNotificationPermission: () => Promise<boolean>;
  notificationPermission: NotificationPermission;
  hasUnreadNotifications: boolean;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
};

interface NotificationProviderProps {
  children: ReactNode;
}

// Haversine formula to calculate distance between two points
const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const NotificationProvider = ({ children }: NotificationProviderProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { permission, requestPermission, showNotification, playNotificationSound } = usePushNotifications();
  const { 
    requestPermissionAndGetToken: requestFCMPermission, 
    isSupported: isFCMSupported 
  } = useFirebasePushNotifications();
  const [pendingNotifications, setPendingNotifications] = useState<EmergencyNotification[]>([]);
  const [nurseId, setNurseId] = useState<string | null>(null);
  const [isApprovedNurse, setIsApprovedNurse] = useState(false);
  const [nurseLocation, setNurseLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [nurseRadius, setNurseRadius] = useState<number>(10); // Default 10km
  const [counterFlash, setCounterFlash] = useState<CounterFlash | null>(null);

  const playBeep = useCallback(() => {
    try { playNotificationSound(); } catch { /* noop */ }
  }, [playNotificationSound]);

  // Get nurse's current location
  useEffect(() => {
    if (!isApprovedNurse) return;

    const getLocation = () => {
      if (!navigator.geolocation) return;
      
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setNurseLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          console.log('Nurse location updated:', position.coords.latitude, position.coords.longitude);
        },
        (error) => {
          console.log('Location error:', error.message);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    };

    // Get location immediately and then every 5 minutes
    getLocation();
    const interval = setInterval(getLocation, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, [isApprovedNurse]);

  // Check if user is an approved nurse
  const { nurse: myNurse } = useMyNurse();
  useEffect(() => {
    if (user && myNurse?.status === 'approved' && myNurse?.is_active !== false) {
      setNurseId(myNurse.id);
      setIsApprovedNurse(true);
      setNurseRadius(myNurse.home_visit_radius || 10);
    } else {
      setNurseId(null);
      setIsApprovedNurse(false);
    }
  }, [user, myNurse]);

  // Subscribe to emergency requests if user is an approved nurse
  // NOTE: This hook must come AFTER the handleNewEmergencyRequest definition
  // so it's moved down in the file

  // Service worker message listener is defined after handleNewEmergencyRequest

  const handleNewEmergencyRequest = useCallback((request: any) => {
    try {
      
      // Validate request data - prevent crashes from missing data
      if (!request || !request.id) {
        console.warn('Invalid emergency request data received');
        return;
      }
      
      // Check distance if we have nurse location
      let distance: number | null = null;
      if (nurseLocation && request.location_lat && request.location_lng) {
        distance = calculateDistance(
          nurseLocation.lat,
          nurseLocation.lng,
          request.location_lat,
          request.location_lng
        );
        
        console.log('Distance to request:', distance, 'km, Nurse radius:', nurseRadius, 'km');
        
        // Only notify if within radius (default 10km if not set)
        if (distance > nurseRadius) {
          console.log('Request too far, skipping notification');
          return;
        }
      }
      
      const urgencyType = request.urgency === 'critical' ? 'critical' : 
                          request.urgency === 'within_1_hour' ? 'urgent' : 'info';
      
      const urgencyLabel = request.urgency === 'critical' ? '🚨 CRITICAL' :
                           request.urgency === 'within_1_hour' ? '⏰ URGENT' : '📅 Scheduled';

      const servicesText = Array.isArray(request.services_needed) 
        ? request.services_needed.slice(0, 2).join(', ')
        : 'Nursing care';

      const title = `${urgencyLabel} - New Emergency Request!`;
      const message = `Patient needs: ${servicesText}${request.city ? ` in ${request.city}` : ''}${distance ? ` (${distance.toFixed(1)}km away)` : ''}`;

      // Play sound immediately - wrapped in try-catch
      try {
        console.log('Playing notification sound');
        playNotificationSound();
      } catch (soundError) {
        console.warn('Could not play notification sound:', soundError);
      }

      // Show browser/system notification - wrapped in try-catch
      console.log('Notification permission:', permission);
      if (permission === 'granted') {
        try {
          console.log('Showing system notification');
          showNotification({
            title,
            body: message,
            data: { url: '/nurse-emergency-feed' }
          });
        } catch (notifError) {
          console.warn('Could not show system notification:', notifError);
        }
      }

      // Add to flash notifications queue (in-app InDrive-style notification)
      const notification: EmergencyNotification = {
        id: request.id,
        title,
        message,
        type: urgencyType,
        navigateTo: '/nurse-emergency-feed',
        createdAt: new Date(),
        patientName: request.patient_name || 'Patient',
        patientPhone: request.patient_phone || null,
        city: request.city || null,
        locationAddress: request.location_address || null,
        services: Array.isArray(request.services_needed) ? request.services_needed : [],
        urgency: request.urgency || 'scheduled',
        distance: distance ? Math.round(distance * 10) / 10 : null,
        patientOfferPrice: request.patient_offer_price || null,
      };

      setPendingNotifications((prev) => {
        // Don't add duplicate notifications
        if (prev.some((n) => n.id === notification.id)) return prev;
        const updated = [notification, ...prev];
        console.log('Updated pending notifications:', updated.length);
        return updated;
      });
    } catch (error) {
      console.error('Error in handleNewEmergencyRequest:', error);
      // Don't crash - just log the error
    }
  }, [permission, showNotification, playNotificationSound, nurseLocation, nurseRadius]);

  // The newest handler, so the live listeners below never restart when the nurse's location changes.
  const handlerRef = useRef(handleNewEmergencyRequest);
  useEffect(() => { handlerRef.current = handleNewEmergencyRequest; }, [handleNewEmergencyRequest]);
  const liveRequestsRef = useRef<Record<string, any>[]>([]);

  // An approved nurse the admin has left Live gets a pop-up for every new live request.
  useEffect(() => {
    if (!isApprovedNurse || !nurseId) return;
    return watchLiveRequests((rows, added) => {
      liveRequestsRef.current = rows;
      added.forEach((request) => {
        try {
          handlerRef.current(request);
        } catch (err) {
          console.error('Error handling emergency request:', err);
        }
      });
      // A request that was taken or cancelled no longer waits in the queue.
      setPendingNotifications((prev) => prev.filter((n) => rows.some((row) => row.id === n.id)));
    }, (error) => {
      // Never fail silently: a refused listener means this nurse gets no emergency pop-ups.
      console.error('Emergency requests could not be watched:', error);
    });
  }, [isApprovedNurse, nurseId]);

  // Listen for service worker messages (notification clicks from background)
  useEffect(() => {
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_CLICKED' && event.data?.data?.requestId) {
        const request = liveRequestsRef.current.find((row) => row.id === event.data.data.requestId);
        if (request) handlerRef.current(request);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
    };
  }, []);

  // === Offer pop-ups ===
  // Nurse side: the patient countered my offer, or accepted it.
  useEffect(() => {
    if (!isApprovedNurse || !nurseId || !user) return;
    return watchNurseOffers(user.id, (_rows, changes) => {
      for (const { row: n, before: o, type } of changes) {
        if (type !== 'modified') continue;
        if (n.status === 'accepted' && o?.status !== 'accepted') {
          playBeep();
          toast.success('🎉 Your offer was accepted! The patient is waiting for you.', {
            duration: 15000,
            action: { label: 'Go to Job', onClick: () => navigate(`/nurse-active-job/${n.request_id}`) },
          });
          continue;
        }
        const counterChanged = n.patient_counter_price && n.patient_counter_price !== o?.patient_counter_price;
        if (!counterChanged || n.status !== 'countered') continue;
        playBeep();
        setCounterFlash({
          offer: n,
          offerId: n.id,
          requestId: n.request_id,
          role: 'nurse',
          counterpartyName: n.patient_name || 'Patient',
          myCurrentPrice: n.offered_price,
          theirCounterPrice: n.patient_counter_price,
          etaMinutes: n.eta_minutes,
        });
      }
    });
  }, [isApprovedNurse, nurseId, user, playBeep, navigate]);

  // Patient side: a nurse sent a new offer, or answered my counter offer with a new price.
  useEffect(() => {
    if (!user) return;
    return watchPatientOffers(user.id, (_rows, changes) => {
      for (const { row: n, before: o, type } of changes) {
        const onRequestPage = window.location.pathname === `/emergency-request/${n.request_id}`;
        if (type === 'added' && n.status === 'pending') {
          playBeep();
          if (!onRequestPage) {
            toast.success(`${n.nurse_name || 'A nurse'} sent an offer: PKR ${Number(n.offered_price).toLocaleString()}`, {
              duration: 15000,
              action: { label: 'View Offers', onClick: () => navigate(`/emergency-request/${n.request_id}`) },
            });
          }
          continue;
        }
        const nurseResponded = type === 'modified' && o?.status === 'countered' && n.status === 'pending';
        if (!nurseResponded) continue;
        playBeep();
        setCounterFlash({
          offer: n,
          offerId: n.id,
          requestId: n.request_id,
          role: 'patient',
          counterpartyName: n.nurse_name || 'Nurse',
          myCurrentPrice: o?.patient_counter_price || o?.offered_price || 0,
          theirCounterPrice: n.offered_price,
          etaMinutes: n.eta_minutes,
        });
      }
    });
  }, [user, playBeep, navigate]);


  // Combined permission request that also enables FCM
  const requestNotificationPermission = useCallback(async (): Promise<boolean> => {
    const browserResult = await requestPermission();
    
    // Also request FCM permission if supported
    if (isFCMSupported && browserResult) {
      await requestFCMPermission();
    }
    
    return browserResult;
  }, [requestPermission, requestFCMPermission, isFCMSupported]);

  const dismissNotification = useCallback((id: string) => {
    setPendingNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const currentNotification = pendingNotifications[0];

  // Safe dismiss function that won't crash
  const safelyDismissNotification = useCallback((id: string) => {
    try {
      dismissNotification(id);
    } catch (err) {
      console.error('Error dismissing notification:', err);
      // Force clear all notifications as fallback
      setPendingNotifications([]);
    }
  }, [dismissNotification]);

  return (
    <NotificationContext.Provider
      value={{
        pendingNotifications,
        dismissNotification,
        requestNotificationPermission,
        notificationPermission: permission,
        hasUnreadNotifications: pendingNotifications.length > 0,
      }}
    >
      {children}
      
      {/* InDrive-Style Emergency Flash Notification - wrapped in error boundary */}
      <NotificationSystemErrorBoundary 
        onError={() => {
          console.error('Emergency notification crashed, clearing notifications');
          setPendingNotifications([]);
        }}
      >
        {currentNotification && nurseId && isApprovedNurse && (
          <EmergencyFlashNotification
            requestId={currentNotification.id}
            patientName={currentNotification.patientName}
            patientPhone={currentNotification.patientPhone || undefined}
            city={currentNotification.city}
            locationAddress={currentNotification.locationAddress}
            services={currentNotification.services}
            urgency={currentNotification.urgency}
            distance={currentNotification.distance}
            patientOfferPrice={currentNotification.patientOfferPrice}
            nurseId={nurseId}
            request={liveRequestsRef.current.find((row) => row.id === currentNotification.id) ?? null}
            nurse={myNurse}
            onDismiss={() => safelyDismissNotification(currentNotification.id)}
            onAccepted={() => safelyDismissNotification(currentNotification.id)}
            autoHideSeconds={45}
          />
        )}
      </NotificationSystemErrorBoundary>

      {counterFlash && (
        <CounterOfferFlashNotification
          {...counterFlash}
          onDismiss={() => setCounterFlash(null)}
          autoHideSeconds={60}
        />
      )}
    </NotificationContext.Provider>
  );
};

export default NotificationProvider;
