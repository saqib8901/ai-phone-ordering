import { useState, useRef, useEffect, useCallback } from 'react';
import { Phone, ArrowRight, Search, Loader2, PhoneOff, ShoppingCart, Calendar, HelpCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { motion, AnimatePresence } from 'framer-motion';
import { RetellWebClient } from 'retell-client-js-sdk';

const API_BASE = import.meta.env.VITE_API_URL || 'https://ai-phone-ordering-tv3y.onrender.com';

const businessTypes = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'salon', label: 'Salon / Spa' },
  { value: 'dental', label: 'Dental Office' },
  { value: 'medical', label: 'Medical Practice' },
  { value: 'hvac', label: 'HVAC / Home Services' },
  { value: 'other', label: 'Other' },
];

interface PlacePrediction {
  place_id: string;
  description: string;
  structured_formatting: {
    main_text: string;
    secondary_text: string;
  };
}

interface ChatMessage {
  role: 'bot' | 'user';
  text: string;
}

const questions = [
  {
    id: 'locations',
    text: 'How many locations do you own?',
    chips: ['1', '2–5', '6+'],
  },
  {
    id: 'posSystem',
    text: 'What POS system do you use?',
    chips: ['Toast', 'Square', 'Clover', 'Other'],
  },
  {
    id: 'features',
    text: 'What features most interest you?',
    chips: ['24/7 AI Phone Answering', 'Order Taking', 'Appointment Booking', 'All of the above'],
  },
  {
    id: 'contactName',
    text: "What's your full name?",
    inputType: 'text',
    placeholder: 'Your name',
  },
  {
    id: 'phone',
    text: "What's the best number to reach you at?",
    inputType: 'tel',
    placeholder: '(555) 123-4567',
  },
  {
    id: 'email',
    text: 'What is your email?',
    inputType: 'email',
    placeholder: 'you@example.com',
  },
];

const suggestionChips = [
  { icon: ShoppingCart, label: 'Place a test order' },
  { icon: Calendar, label: 'Book a reservation' },
  { icon: HelpCircle, label: 'Ask about hours & menu' },
  { icon: RefreshCw, label: 'Modify or cancel an order' },
];

// ── Chat questionnaire (step 2) ──────────────────────────────────────────────

function ChatQuestionnaire({
  businessName,
  businessType,
  businessAddress,
  onComplete,
  onBack,
}: {
  businessName: string;
  businessType: string;
  businessAddress: string;
  onComplete: (answers: Record<string, string>) => void;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'bot', text: questions[0].text },
  ]);
  const [currentQ, setCurrentQ] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [waitingForNext, setWaitingForNext] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleAnswer = (answer: string) => {
    if (waitingForNext) return;
    const q = questions[currentQ];
    const newAnswers = { ...answers, [q.id]: answer };
    setAnswers(newAnswers);
    setMessages((prev) => [...prev, { role: 'user', text: answer }]);
    setInputValue('');
    setWaitingForNext(true);

    const next = currentQ + 1;
    setTimeout(() => {
      if (next < questions.length) {
        setMessages((prev) => [...prev, { role: 'bot', text: questions[next].text }]);
        setCurrentQ(next);
      } else {
        onComplete(newAnswers);
      }
      setWaitingForNext(false);
    }, 400);
  };

  const q = questions[currentQ];

  return (
    <div className="bg-gray-950 rounded-2xl border border-gray-800 overflow-hidden flex flex-col" style={{ minHeight: 340 }}>
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-800">
        <button onClick={onBack} className="text-gray-500 hover:text-gray-300 text-xs mr-1 transition-colors">
          ← Back
        </button>
        <div className="w-7 h-7 rounded-full bg-green-500/20 flex items-center justify-center">
          <Phone className="w-3.5 h-3.5 text-green-400" />
        </div>
        <div>
          <p className="text-xs font-semibold text-white">{businessName}</p>
          <p className="text-[10px] text-gray-500">RetroActive AI Setup</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3" style={{ maxHeight: 260 }}>
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'bot' && (
              <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center mr-2 flex-shrink-0 mt-0.5">
                <Phone className="w-3 h-3 text-green-400" />
              </div>
            )}
            <div
              className={`px-3 py-2 rounded-2xl text-sm max-w-[80%] ${
                msg.role === 'bot'
                  ? 'bg-gray-800 text-gray-100 rounded-tl-md'
                  : 'bg-blue-600 text-white rounded-tr-md'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {waitingForNext && (
          <div className="flex justify-start">
            <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center mr-2 flex-shrink-0">
              <Phone className="w-3 h-3 text-green-400" />
            </div>
            <div className="bg-gray-800 rounded-2xl rounded-tl-md px-3 py-2">
              <div className="flex gap-1 items-center h-4">
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      {!waitingForNext && currentQ < questions.length && (
        <div className="px-4 pb-3 border-t border-gray-800 pt-3">
          {q.chips ? (
            <div className="flex flex-wrap gap-2">
              {q.chips.map((chip) => (
                <button
                  key={chip}
                  onClick={() => handleAnswer(chip)}
                  className="px-3 py-1.5 rounded-full border border-gray-700 text-gray-300 text-xs hover:bg-gray-800 hover:border-blue-500 hover:text-white transition-all"
                >
                  {chip}
                </button>
              ))}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputValue.trim()) handleAnswer(inputValue.trim());
              }}
              className="flex gap-2"
            >
              <Input
                type={q.inputType}
                placeholder={q.placeholder}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                autoFocus
                className="h-9 text-sm bg-gray-900 border-gray-700 text-white placeholder:text-gray-600 focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!inputValue.trim()}
                className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 flex items-center justify-center transition-colors flex-shrink-0"
              >
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

// ── Calling screen (step 3) ───────────────────────────────────────────────────

function CallingScreen({
  businessName,
  leadId,
  onBack,
}: {
  businessName: string;
  leadId: number | null;
  onBack: () => void;
}) {
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'active' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const retellClientRef = useRef<RetellWebClient | null>(null);

  const startCall = async () => {
    setCallState('connecting');
    setErrorMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/demo/start-call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessName, leadId }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        throw new Error(error || 'Failed to get token');
      }
      const { access_token } = await res.json();

      const client = new RetellWebClient();
      retellClientRef.current = client;

      client.on('call_started', () => setCallState('active'));
      client.on('call_ended', () => {
        setCallState('idle');
        retellClientRef.current = null;
      });
      client.on('error', () => {
        setCallState('error');
        setErrorMessage('Call failed. Please try again.');
        retellClientRef.current = null;
      });

      await client.startCall({ accessToken: access_token });
    } catch (err) {
      setCallState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Failed to start call');
      retellClientRef.current = null;
    }
  };

  const endCall = () => {
    retellClientRef.current?.stopCall();
    retellClientRef.current = null;
    setCallState('idle');
  };

  return (
    <div className="bg-gray-950 rounded-2xl border border-gray-800 overflow-hidden">
      <div className="px-5 py-6 flex flex-col items-center text-center">
        {/* Business pill */}
        <div className="px-3 py-1 rounded-full bg-gray-800 text-gray-300 text-xs font-medium mb-5">
          {businessName}
        </div>

        {/* Animated phone icon */}
        <div className="relative w-20 h-20 mb-5">
          {callState === 'active' ? (
            <>
              <div className="absolute inset-0 rounded-full bg-green-500/20 animate-ping" />
              <div className="absolute inset-2 rounded-full bg-green-500/30 animate-pulse" />
            </>
          ) : callState === 'connecting' ? (
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-blue-500 animate-spin" />
          ) : (
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" fill="none" stroke="#1f2937" strokeWidth="4" />
              <circle
                cx="40" cy="40" r="34" fill="none"
                stroke="#3b82f6" strokeWidth="4"
                strokeDasharray="160 54"
                strokeLinecap="round"
              />
            </svg>
          )}
          <div className={`absolute inset-0 flex items-center justify-center rounded-full ${
            callState === 'active' ? 'bg-green-500/10' : 'bg-blue-500/10'
          }`}>
            <Phone className={`w-8 h-8 ${callState === 'active' ? 'text-green-400' : 'text-blue-400'}`} />
          </div>
        </div>

        <h3 className="text-lg font-bold text-white mb-1">
          {callState === 'active'
            ? `Live call with ${businessName}'s AI Agent`
            : callState === 'connecting'
            ? 'Connecting...'
            : `Call ${businessName}'s AI Phone Agent`}
        </h3>
        <p className="text-sm text-gray-400 mb-5">
          {callState === 'active'
            ? 'Speak naturally — the AI is listening'
            : "Try a live conversation with your restaurant's custom Voice AI!"}
        </p>

        {callState === 'error' && (
          <p className="text-xs text-red-400 mb-3">{errorMessage}</p>
        )}

        {callState === 'active' ? (
          <button
            onClick={endCall}
            className="flex items-center gap-2 px-6 py-3 rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            End Call
          </button>
        ) : (
          <button
            onClick={startCall}
            disabled={callState === 'connecting'}
            className="flex items-center gap-2 px-8 py-3 rounded-full bg-green-500 hover:bg-green-400 disabled:opacity-60 text-white font-bold transition-colors"
          >
            {callState === 'connecting' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Phone className="w-4 h-4" />
            )}
            {callState === 'connecting' ? 'Connecting...' : 'Start New Call'}
          </button>
        )}

        {/* Suggestion chips */}
        {callState !== 'active' && (
          <div className="mt-5 w-full">
            <p className="text-[10px] uppercase tracking-wider text-gray-600 mb-2">Try with your AI agent</p>
            <div className="space-y-2">
              {suggestionChips.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg border border-gray-800 text-gray-400 text-xs"
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  {label}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between w-full text-xs text-gray-600">
          <span>{businessName}</span>
          <button onClick={onBack} className="hover:text-gray-400 transition-colors">← Back</button>
        </div>
      </div>
    </div>
  );
}

// ── Main DemoLeadCapture ─────────────────────────────────────────────────────

export function DemoLeadCapture({ variant = 'full' }: { variant?: 'full' | 'mini' }) {
  const [step, setStep] = useState(1);
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessType, setBusinessType] = useState('restaurant');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [leadId, setLeadId] = useState<number | null>(null);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [showPredictions, setShowPredictions] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const autocompleteService = useRef<any>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const win = window as any;
    if (win.google?.maps?.places) {
      autocompleteService.current = new win.google.maps.places.AutocompleteService();
    }
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowPredictions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchPlaces = useCallback((input: string) => {
    if (!autocompleteService.current || input.length < 2) {
      setPredictions([]);
      return;
    }
    autocompleteService.current.getPlacePredictions(
      { input, types: ['establishment'] },
      (results: any[], status: string) => {
        if (status === 'OK' && results) {
          setPredictions(results.slice(0, 5));
          setShowPredictions(true);
        } else {
          setPredictions([]);
        }
      }
    );
  }, []);

  const handleBusinessNameChange = (value: string) => {
    setBusinessName(value);
    searchPlaces(value);
  };

  const handleSelectPlace = (prediction: PlacePrediction) => {
    setBusinessName(prediction.structured_formatting.main_text);
    setBusinessAddress(prediction.structured_formatting.secondary_text);
    setPredictions([]);
    setShowPredictions(false);
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (businessName.trim()) setStep(2);
  };

  const handleQuestionnaireComplete = async (answers: Record<string, string>) => {
    // Submit lead and store the returned ID so the call transcript can be linked
    try {
      const res = await fetch(`${API_BASE}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          businessAddress,
          businessType,
          locations: answers.locations,
          posSystem: answers.posSystem,
          features: answers.features,
          contactName: answers.contactName,
          phone: answers.phone,
          email: answers.email,
          source: 'landing_demo',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.id) setLeadId(data.id);
      }
    } catch { /* silent */ }
    setStep(3);
  };

  // Mini variant for CTA section
  if (variant === 'mini') {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!phoneNumber.trim()) return;
          setIsSubmitting(true);
          try {
            await fetch(`${API_BASE}/api/leads`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ phone: phoneNumber, source: 'landing_cta' }),
            });
          } catch { /* silent */ }
          setIsSubmitting(false);
        }}
        className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
      >
        <Input
          type="tel"
          placeholder="Enter your phone number"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          className="h-12 text-base"
        />
        <Button
          type="submit"
          disabled={isSubmitting}
          className="gradient-primary text-primary-foreground shadow-button h-12 px-6 font-semibold whitespace-nowrap"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4 mr-2" />}
          Call Me Now
        </Button>
      </form>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {step === 1 && (
        <motion.div
          key="step1"
          initial={{ opacity: 0, x: 0 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-2xl shadow-premium p-5 md:p-6 border border-border/50"
        >
          <form onSubmit={handleStep1Submit}>
            <h3 className="text-lg font-bold text-foreground mb-1">
              Hear your AI receptionist in 60 seconds
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Find your restaurant and try an instant AI demo
            </p>

            <div className="space-y-3">
              <div ref={searchRef} className="relative">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Search your restaurant name..."
                    value={businessName}
                    onChange={(e) => handleBusinessNameChange(e.target.value)}
                    onFocus={() => predictions.length > 0 && setShowPredictions(true)}
                    className="pl-10 h-11"
                  />
                </div>
                {showPredictions && predictions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white rounded-xl border border-border shadow-deep overflow-hidden">
                    {predictions.map((prediction) => (
                      <button
                        key={prediction.place_id}
                        type="button"
                        className="w-full text-left px-4 py-2.5 hover:bg-muted/50 transition-colors border-b border-border/50 last:border-0"
                        onClick={() => handleSelectPlace(prediction)}
                      >
                        <p className="text-sm font-medium text-foreground">
                          {prediction.structured_formatting.main_text}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {prediction.structured_formatting.secondary_text}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {businessAddress && (
                <p className="text-xs text-muted-foreground px-1">{businessAddress}</p>
              )}

              <Select value={businessType} onValueChange={setBusinessType}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Business type" />
                </SelectTrigger>
                <SelectContent>
                  {businessTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                type="submit"
                disabled={!businessName.trim()}
                className="w-full gradient-primary text-primary-foreground shadow-button h-11 font-semibold group"
              >
                Next: Get Your Demo
                <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          </form>
        </motion.div>
      )}

      {step === 2 && (
        <motion.div
          key="step2"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >
          <ChatQuestionnaire
            businessName={businessName}
            businessType={businessType}
            businessAddress={businessAddress}
            onComplete={handleQuestionnaireComplete}
            onBack={() => setStep(1)}
          />
        </motion.div>
      )}

      {step === 3 && (
        <motion.div
          key="step3"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25 }}
        >
          <CallingScreen
            businessName={businessName}
            leadId={leadId}
            onBack={() => setStep(2)}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
