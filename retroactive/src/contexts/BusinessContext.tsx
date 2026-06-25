import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';

export type BusinessType = 
  | 'restaurant'
  | 'barbershop'
  | 'salon'
  | 'hvac'
  | 'plumber'
  | 'auto_repair'
  | 'automotive'
  | 'cleaning'
  | 'pet_groomer'
  | 'dental'
  | 'medical'
  | 'retail'
  | 'other';

export type BusinessCategory = 'restaurant' | 'beauty' | 'field_service' | 'cleaning' | 'medical' | 'retail' | 'other';

interface IndustryFields {
  // Restaurant
  hasTableNumbers: boolean;
  hasDeliveryAddress: boolean;
  hasSpecialInstructions: boolean;
  hasTipTracking: boolean;
  // Beauty (barbershop, salon, pet_groomer)
  hasStylistAssignment: boolean;
  hasBeforeAfterPhotos: boolean;
  hasPreferredStylist: boolean;
  hasAppointmentDuration: boolean;
  // Field Service (hvac, plumber, auto_repair)
  hasServiceAddress: boolean;
  hasEmergencyIndicator: boolean;
  hasPartsTracking: boolean;
  hasTechnicianAssignment: boolean;
  hasEstimatedCompletion: boolean;
  // Cleaning
  hasPropertySize: boolean;
  hasFrequencyOptions: boolean;
  hasRoomCount: boolean;
  // Medical
  hasPatientRecords: boolean;
  hasInsuranceInfo: boolean;
}

interface BusinessContextType {
  businessType: BusinessType;
  businessCategory: BusinessCategory;
  setBusinessType: (type: BusinessType) => void;
  terminology: {
    services: string;
    service: string;
    orders: string;
    order: string;
    deliveryMethod: string;
    pickup: string;
    delivery: string;
    worker: string;
    workers: string;
  };
  industryFields: IndustryFields;
  isServiceBusiness: boolean;
  isRestaurant: boolean;
  isBeauty: boolean;
  isFieldService: boolean;
  isCleaning: boolean;
  isMedical: boolean;
  isRetail: boolean;
}

const getCategory = (type: BusinessType): BusinessCategory => {
  if (type === 'restaurant') return 'restaurant';
  if (['barbershop', 'salon', 'pet_groomer'].includes(type)) return 'beauty';
  if (['hvac', 'plumber', 'auto_repair', 'automotive'].includes(type)) return 'field_service';
  if (type === 'cleaning') return 'cleaning';
  if (['dental', 'medical'].includes(type)) return 'medical';
  if (type === 'retail') return 'retail';
  return 'other';
};

const getIndustryFields = (category: BusinessCategory): IndustryFields => ({
  // Restaurant
  hasTableNumbers: category === 'restaurant',
  hasDeliveryAddress: category === 'restaurant',
  hasSpecialInstructions: category === 'restaurant',
  hasTipTracking: category === 'restaurant',
  // Beauty
  hasStylistAssignment: category === 'beauty',
  hasBeforeAfterPhotos: category === 'beauty' || category === 'field_service',
  hasPreferredStylist: category === 'beauty',
  hasAppointmentDuration: category === 'beauty' || category === 'medical',
  // Field Service
  hasServiceAddress: category === 'field_service',
  hasEmergencyIndicator: category === 'field_service',
  hasPartsTracking: category === 'field_service',
  hasTechnicianAssignment: category === 'field_service',
  hasEstimatedCompletion: category === 'field_service',
  // Cleaning
  hasPropertySize: category === 'cleaning',
  hasFrequencyOptions: category === 'cleaning',
  hasRoomCount: category === 'cleaning',
  // Medical
  hasPatientRecords: category === 'medical',
  hasInsuranceInfo: category === 'medical',
});

const terminologyMap: Record<BusinessType, BusinessContextType['terminology']> = {
  restaurant: {
    services: 'Menu Items', service: 'Menu Item', orders: 'Orders', order: 'Order',
    deliveryMethod: 'Order Type', pickup: 'Pickup', delivery: 'Delivery',
    worker: 'Server', workers: 'Staff',
  },
  barbershop: {
    services: 'Services', service: 'Service', orders: 'Bookings', order: 'Booking',
    deliveryMethod: 'Service Type', pickup: 'Walk-in', delivery: 'Appointment',
    worker: 'Barber', workers: 'Barbers',
  },
  salon: {
    services: 'Services', service: 'Service', orders: 'Bookings', order: 'Booking',
    deliveryMethod: 'Service Type', pickup: 'Walk-in', delivery: 'Appointment',
    worker: 'Stylist', workers: 'Stylists',
  },
  hvac: {
    services: 'Services', service: 'Service', orders: 'Jobs', order: 'Job',
    deliveryMethod: 'Service Type', pickup: 'On-site', delivery: 'Scheduled Visit',
    worker: 'Technician', workers: 'Technicians',
  },
  plumber: {
    services: 'Services', service: 'Service', orders: 'Jobs', order: 'Job',
    deliveryMethod: 'Service Type', pickup: 'Emergency', delivery: 'Scheduled',
    worker: 'Plumber', workers: 'Plumbers',
  },
  auto_repair: {
    services: 'Services', service: 'Service', orders: 'Jobs', order: 'Job',
    deliveryMethod: 'Service Type', pickup: 'Drop-off', delivery: 'Appointment',
    worker: 'Mechanic', workers: 'Mechanics',
  },
  automotive: {
    services: 'Services', service: 'Service', orders: 'Jobs', order: 'Job',
    deliveryMethod: 'Service Type', pickup: 'Drop-off', delivery: 'Appointment',
    worker: 'Mechanic', workers: 'Mechanics',
  },
  cleaning: {
    services: 'Services', service: 'Service', orders: 'Bookings', order: 'Booking',
    deliveryMethod: 'Service Type', pickup: 'One-time', delivery: 'Recurring',
    worker: 'Cleaner', workers: 'Cleaners',
  },
  pet_groomer: {
    services: 'Services', service: 'Service', orders: 'Bookings', order: 'Booking',
    deliveryMethod: 'Service Type', pickup: 'Drop-off', delivery: 'Appointment',
    worker: 'Groomer', workers: 'Groomers',
  },
  dental: {
    services: 'Treatments', service: 'Treatment', orders: 'Appointments', order: 'Appointment',
    deliveryMethod: 'Visit Type', pickup: 'Check-up', delivery: 'Procedure',
    worker: 'Dentist', workers: 'Staff',
  },
  medical: {
    services: 'Services', service: 'Service', orders: 'Appointments', order: 'Appointment',
    deliveryMethod: 'Visit Type', pickup: 'Consultation', delivery: 'Follow-up',
    worker: 'Doctor', workers: 'Staff',
  },
  retail: {
    services: 'Products', service: 'Product', orders: 'Orders', order: 'Order',
    deliveryMethod: 'Fulfillment', pickup: 'In-store', delivery: 'Shipping',
    worker: 'Associate', workers: 'Staff',
  },
  other: {
    services: 'Services', service: 'Service', orders: 'Bookings', order: 'Booking',
    deliveryMethod: 'Type', pickup: 'Standard', delivery: 'Premium',
    worker: 'Staff', workers: 'Staff',
  },
};

const BusinessContext = createContext<BusinessContextType | undefined>(undefined);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  
  // Sync business type from user data (backend) with fallback to localStorage
  const [businessType, setBusinessTypeState] = useState<BusinessType>(() => {
    // First try user data, then localStorage, then default
    const userType = user?.businessType || user?.tenant?.businessType;
    if (userType && terminologyMap[userType as BusinessType]) {
      return userType as BusinessType;
    }
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('businessType') as BusinessType;
      if (stored && terminologyMap[stored]) return stored;
    }
    return 'restaurant';
  });

  // Sync with user data when it changes
  useEffect(() => {
    const userType = user?.businessType || user?.tenant?.businessType;
    if (userType && terminologyMap[userType as BusinessType]) {
      setBusinessTypeState(userType as BusinessType);
      localStorage.setItem('businessType', userType);
    }
  }, [user?.businessType, user?.tenant?.businessType]);

  const setBusinessType = (type: BusinessType) => {
    setBusinessTypeState(type);
    localStorage.setItem('businessType', type);
  };

  const businessCategory = getCategory(businessType);
  const terminology = terminologyMap[businessType] || terminologyMap.other;
  const industryFields = getIndustryFields(businessCategory);
  const isRestaurant = businessCategory === 'restaurant';
  const isBeauty = businessCategory === 'beauty';
  const isFieldService = businessCategory === 'field_service';
  const isCleaning = businessCategory === 'cleaning';
  const isMedical = businessCategory === 'medical';
  const isRetail = businessCategory === 'retail';
  const isServiceBusiness = !isRestaurant && !isRetail;

  return (
    <BusinessContext.Provider
      value={{
        businessType,
        businessCategory,
        setBusinessType,
        terminology,
        industryFields,
        isServiceBusiness,
        isRestaurant,
        isBeauty,
        isFieldService,
        isCleaning,
        isMedical,
        isRetail,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const context = useContext(BusinessContext);
  if (context === undefined) {
    throw new Error('useBusiness must be used within a BusinessProvider');
  }
  return context;
}
