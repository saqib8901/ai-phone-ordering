import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { UserPlus, Phone, Mail, Building2, ChevronDown, ChevronUp, Loader2, MessageSquare } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AdminLayout from '@/components/layouts/AdminLayout';
import { format } from 'date-fns';

const API_BASE_URL = 'https://ai-phone-ordering-tv3y.onrender.com';

interface DemoLead {
  id: number;
  business_name: string | null;
  business_address: string | null;
  business_type: string | null;
  locations: string | null;
  pos_system: string | null;
  features: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  retell_call_id: string | null;
  call_transcript: string | null;
  created_at: string;
}

function useDemoLeads() {
  const [leads, setLeads] = useState<DemoLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    fetch(`${API_BASE_URL}/admin/demo-leads`, {
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
    })
      .then(r => r.json())
      .then(data => {
        if (data.leads) setLeads(data.leads);
        else setError('Failed to load leads');
      })
      .catch(() => setError('Failed to load leads'))
      .finally(() => setLoading(false));
  }, []);

  return { leads, loading, error };
}

const businessTypeLabels: Record<string, string> = {
  restaurant: 'Restaurant',
  salon: 'Salon / Spa',
  dental: 'Dental Office',
  medical: 'Medical Practice',
  hvac: 'HVAC / Home Services',
  other: 'Other',
};

export default function DemoLeads() {
  const { leads, loading, error } = useDemoLeads();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const toggleExpand = (id: number) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  return (
    <AdminLayout>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="space-y-6"
      >
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <UserPlus className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Potential Clients</h1>
            <p className="text-sm text-muted-foreground">Demo leads captured from the landing page</p>
          </div>
          {!loading && (
            <Badge variant="secondary" className="ml-auto">
              {leads.length} {leads.length === 1 ? 'lead' : 'leads'}
            </Badge>
          )}
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">All Leads</CardTitle>
            <CardDescription>
              Click any row to see full form answers and call transcript
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loading && (
              <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Loading leads…</span>
              </div>
            )}
            {error && (
              <div className="py-12 text-center text-sm text-destructive">{error}</div>
            )}
            {!loading && !error && leads.length === 0 && (
              <div className="py-16 text-center text-sm text-muted-foreground">
                No leads yet. They'll appear here after someone completes the landing page demo.
              </div>
            )}
            {!loading && !error && leads.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Business</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Called</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leads.map(lead => {
                    const isExpanded = expandedId === lead.id;
                    return (
                      <>
                        <TableRow
                          key={lead.id}
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => toggleExpand(lead.id)}
                        >
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {format(new Date(lead.created_at), 'MMM d, yyyy')}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{lead.business_name || '—'}</div>
                            {lead.business_address && (
                              <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                                {lead.business_address}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{lead.contact_name || '—'}</TableCell>
                          <TableCell>
                            {lead.phone ? (
                              <div className="flex items-center gap-1 text-sm">
                                <Phone className="w-3 h-3 text-muted-foreground" />
                                {lead.phone}
                              </div>
                            ) : '—'}
                          </TableCell>
                          <TableCell>
                            {lead.email ? (
                              <div className="flex items-center gap-1 text-sm">
                                <Mail className="w-3 h-3 text-muted-foreground" />
                                {lead.email}
                              </div>
                            ) : '—'}
                          </TableCell>
                          <TableCell>
                            {lead.business_type ? (
                              <div className="flex items-center gap-1 text-sm">
                                <Building2 className="w-3 h-3 text-muted-foreground" />
                                {businessTypeLabels[lead.business_type] ?? lead.business_type}
                              </div>
                            ) : '—'}
                          </TableCell>
                          <TableCell>
                            {lead.retell_call_id ? (
                              <Badge variant="default" className="text-xs">Called</Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs text-muted-foreground">Not yet</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {isExpanded
                              ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                              : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow key={`${lead.id}-detail`} className="bg-muted/30">
                            <TableCell colSpan={8} className="py-4 px-6">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Form answers */}
                                <div className="space-y-3">
                                  <h4 className="text-sm font-semibold">Form Answers</h4>
                                  <dl className="space-y-2 text-sm">
                                    <div className="flex gap-2">
                                      <dt className="text-muted-foreground w-28 shrink-0">Locations</dt>
                                      <dd>{lead.locations || '—'}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="text-muted-foreground w-28 shrink-0">POS System</dt>
                                      <dd>{lead.pos_system || '—'}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="text-muted-foreground w-28 shrink-0">Features</dt>
                                      <dd>{lead.features || '—'}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="text-muted-foreground w-28 shrink-0">Source</dt>
                                      <dd>{lead.source || '—'}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="text-muted-foreground w-28 shrink-0">Address</dt>
                                      <dd>{lead.business_address || '—'}</dd>
                                    </div>
                                  </dl>
                                </div>

                                {/* Call transcript */}
                                <div className="space-y-3">
                                  <h4 className="text-sm font-semibold flex items-center gap-2">
                                    <MessageSquare className="w-4 h-4" />
                                    Call Transcript
                                  </h4>
                                  {lead.call_transcript ? (
                                    <pre className="text-xs text-muted-foreground whitespace-pre-wrap bg-background border rounded-md p-3 max-h-64 overflow-y-auto">
                                      {lead.call_transcript}
                                    </pre>
                                  ) : (
                                    <p className="text-sm text-muted-foreground italic">
                                      {lead.retell_call_id
                                        ? 'Transcript not yet received from Retell.'
                                        : 'No call made yet.'}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </AdminLayout>
  );
}
