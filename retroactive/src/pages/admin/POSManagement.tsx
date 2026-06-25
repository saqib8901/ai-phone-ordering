import { Zap } from 'lucide-react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Card, CardContent } from '@/components/ui/card';

export default function POSManagement() {
  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">POS Integrations</h1>
          <p className="text-muted-foreground">Monitor and manage tenant POS integrations</p>
        </div>

        {/* Empty State */}
        <Card className="bg-card border-border">
          <CardContent className="py-16">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <Zap className="w-8 h-8 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                No POS Integrations Configured
              </h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                POS integrations will appear here once tenants connect their point-of-sale systems.
                This feature enables automatic order syncing between AI phone orders and POS terminals.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
