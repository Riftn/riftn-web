import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/docs/DocsCard';
import { Link } from 'react-router-dom';
import { ArrowRight } from "lucide-react";
import Copy from "@/components/ui/cut-icons/copy";
import Check from "@/components/ui/cut-icons/check";

import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';

const Donate = () => {
  const { t } = useLanguage();
  const [copiedAddress, setCopiedAddress] = React.useState<string | null>(null);

  const addresses = [
    {
      network: t('donate.evmNetwork'),
      address: '0xb6FCACda06676B775188Dfc9c4D7C4AEb564d3c4'
    },
    {
      network: t('donate.btcNetwork'),
      address: 'bc1qldncd2fejalxjjpa4z5rhkd8rnd0lmchvpdxr2'
    }
  ];

  const copyToClipboard = (address: string, network: string) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(address);
    toast.success(t('donate.addressCopied'), {
      description: `${network} ${t('donate.addressCopiedDesc')}`,
    });
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1 className="text-4xl font-bold text-foreground font-exo">{t('donate.title')}</h1>
        <p className="text-lg text-muted-foreground max-w-2xl">
          {t('donate.subtitle')}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-exo">{t('donate.aboutTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>{t('donate.aboutP1')}</p>
          <p>{t('donate.aboutP2')}</p>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground font-exo">{t('donate.donationAddresses')}</h2>
        <div className="grid gap-4">
          {addresses.map((item) => (
            <Card key={item.network}>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground">{item.network}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-sm text-muted-foreground break-all bg-muted p-3 rounded-lg flex-1">
                      {item.address}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(item.address, item.network)}
                      className="shrink-0"
                    >
                      {copiedAddress === item.address ? (
                        <Check className="w-4 h-4 text-foreground" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Card>
        <CardContent>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground font-exo">{t('donate.daoTitle')}</h2>
            <p className="text-muted-foreground">{t('donate.daoBody')}</p>
            <Link to="/dao" className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-4 hover:opacity-80">
              {t('donate.daoLink')}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Donate;
