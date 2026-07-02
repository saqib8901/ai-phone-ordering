import { useState } from 'react';
import { Phone, Clock, Copy, Check, User, Bot, Mic } from 'lucide-react';

const API_BASE = 'https://ai-phone-ordering-tv3y.onrender.com';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/StatusBadge';
import { Call } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

function parseTranscript(transcript: string): Message[] {
  if (!transcript || !transcript.trim()) return [];

  // Try JSON array format first (some backends store as JSON)
  try {
    const parsed = JSON.parse(transcript);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((msg: any) => msg.role && msg.content)
        .map((msg: any) => ({
          role: (msg.role === 'user' || msg.role === 'customer') ? 'user' as const : 'assistant' as const,
          content: String(msg.content).trim(),
        }));
    }
  } catch {
    // Not JSON, continue with text parsing
  }

  const lines = transcript.split('\n').filter(line => line.trim());
  const messages: Message[] = [];

  for (const line of lines) {
    // [USER]: / [ASSISTANT]: format
    const bracketUser = line.match(/\[USER\]:\s*(.+)/i);
    const bracketAssistant = line.match(/\[ASSISTANT\]:\s*(.+)/i);
    // User: / Assistant: format (without brackets)
    const plainUser = line.match(/^User:\s*(.+)/i);
    const plainAssistant = line.match(/^Assistant:\s*(.+)/i);
    // Customer: / AI: format
    const customerMatch = line.match(/^Customer:\s*(.+)/i);
    const aiMatch = line.match(/^AI:\s*(.+)/i);

    if (bracketUser) {
      messages.push({ role: 'user', content: bracketUser[1].trim() });
    } else if (bracketAssistant) {
      messages.push({ role: 'assistant', content: bracketAssistant[1].trim() });
    } else if (plainUser || customerMatch) {
      messages.push({ role: 'user', content: (plainUser?.[1] || customerMatch?.[1] || '').trim() });
    } else if (plainAssistant || aiMatch) {
      messages.push({ role: 'assistant', content: (plainAssistant?.[1] || aiMatch?.[1] || '').trim() });
    }
  }

  return messages;
}

interface TranscriptModalProps {
  call: Call | null;
  open: boolean;
  onClose: () => void;
}

export function TranscriptModal({ call, open, onClose }: TranscriptModalProps) {
  const [copied, setCopied] = useState(false);

  if (!call) return null;

  const messages = call.transcript ? parseTranscript(call.transcript) : [];

  const formatDuration = (s?: number) => {
    if (!s) return '--';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);

  const getConfidenceColor = (c?: number) => {
    if (!c) return 'text-muted-foreground';
    return c >= 0.85 ? 'text-green-500' : c >= 0.65 ? 'text-yellow-500' : 'text-red-500';
  };

  const handleCopy = async () => {
    if (call.transcript) {
      await navigator.clipboard.writeText(call.transcript);
      setCopied(true);
      toast.success('Transcript copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5 text-primary" />
            Call Transcript
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
          {/* Call Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-muted/50 rounded-lg">
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="font-medium text-sm">{call.customerPhone}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <StatusBadge status={call.status} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Duration</p>
              <p className="font-medium text-sm flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {formatDuration(call.duration)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Confidence</p>
              <p className={cn('font-mono font-medium text-sm', getConfidenceColor(call.confidence))}>
                {call.confidence ? `${(call.confidence * 100).toFixed(0)}%` : '--'}
              </p>
            </div>
          </div>

          {/* Recording Player */}
          {call.recordingUrl && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Mic className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-muted-foreground mb-1">Call Recording</p>
                <audio
                  controls
                  className="w-full h-8"
                  src={`${API_BASE}/twilio/recordings/${call.callSid}?format=mp3`}
                  preload="none"
                >
                  Your browser does not support audio playback.
                </audio>
              </div>
            </div>
          )}

          {/* Transcript Chat */}
          <div className="flex-1 overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-sm">Conversation</h4>
              <Button variant="ghost" size="sm" onClick={handleCopy} disabled={!call.transcript}>
                {copied ? (
                  <Check className="w-4 h-4 mr-1 text-green-500" />
                ) : (
                  <Copy className="w-4 h-4 mr-1" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            
            <ScrollArea className="h-[300px] rounded-lg border bg-background/50 p-4">
              {messages.length > 0 ? (
                <div className="space-y-3">
                  {messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'flex gap-2',
                        msg.role === 'assistant' ? 'justify-end' : 'justify-start'
                      )}
                    >
                      {msg.role === 'user' && (
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-muted-foreground" />
                        </div>
                      )}
                      <div
                        className={cn(
                          'max-w-[75%] rounded-lg px-3 py-2',
                          msg.role === 'user'
                            ? 'bg-muted text-foreground'
                            : 'bg-primary text-primary-foreground'
                        )}
                      >
                        <p className="text-xs font-medium mb-1 opacity-70">
                          {msg.role === 'user' ? 'Customer' : 'AI Assistant'}
                        </p>
                        <p className="text-sm">{msg.content}</p>
                      </div>
                      {msg.role === 'assistant' && (
                        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                          <Bot className="w-4 h-4 text-primary" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  {call.transcript ? (
                    <div className="text-sm whitespace-pre-wrap font-mono">
                      {call.transcript}
                    </div>
                  ) : (
                    'No transcript available'
                  )}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Order Details */}
          {call.extracted_order && (
            <Card>
              <CardContent className="p-4 space-y-3">
                <h4 className="font-semibold text-sm">Order Summary</h4>
                {call.extracted_order.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm">
                    <span>
                      {item.quantity}x {item.name}
                    </span>
                    <span className="font-mono">{formatCurrency(item.price * item.quantity)}</span>
                  </div>
                ))}
                <div className="border-t pt-3 flex justify-between font-semibold">
                  <span>Total</span>
                  <span className="font-mono text-primary">
                    {formatCurrency(call.extracted_order.total)}
                  </span>
                </div>
                <Badge variant="secondary">{call.extracted_order.delivery_method}</Badge>
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
