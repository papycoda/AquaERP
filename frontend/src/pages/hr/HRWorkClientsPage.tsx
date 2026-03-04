import { useEffect, useMemo, useState } from 'react';

import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import { Button, Card, Input, Modal, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import {
  useHrClients,
  useHrCreateClient,
  useHrCreateSite,
  useHrSites,
  useHrUpdateClient,
  useHrUpdateSite
} from '../../hooks';
import type { Client, ClientSite } from '../../types';

type SiteFormState = {
  client_id: string;
  name: string;
  address: string;
  lat: string;
  lng: string;
  radius_m: string;
};

const DEFAULT_RADIUS = '150';

function toNullableString(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function HRWorkClientsPage() {
  const toast = useToast();

  const [clientSearch, setClientSearch] = useState('');
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');

  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientProjectName, setClientProjectName] = useState('');
  const [clientSiteName, setClientSiteName] = useState('');
  const [clientSiteAddress, setClientSiteAddress] = useState('');
  const [clientSiteLat, setClientSiteLat] = useState('');
  const [clientSiteLng, setClientSiteLng] = useState('');
  const [clientSiteRadius, setClientSiteRadius] = useState(DEFAULT_RADIUS);
  const [clientError, setClientError] = useState<string | null>(null);

  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<ClientSite | null>(null);
  const [siteForm, setSiteForm] = useState<SiteFormState>({
    client_id: '',
    name: '',
    address: '',
    lat: '',
    lng: '',
    radius_m: DEFAULT_RADIUS
  });
  const [siteError, setSiteError] = useState<string | null>(null);

  const clientsQuery = useHrClients();
  const sitesQuery = useHrSites(selectedClientId || undefined);

  const createClient = useHrCreateClient();
  const updateClient = useHrUpdateClient();
  const createSite = useHrCreateSite();
  const updateSite = useHrUpdateSite();

  const clients = useMemo(
    () => (clientsQuery.data?.available ? clientsQuery.data.data : []),
    [clientsQuery.data]
  );

  const sites = useMemo(
    () => (sitesQuery.data?.available ? sitesQuery.data.data : []),
    [sitesQuery.data]
  );

  useEffect(() => {
    if (!clients.length) {
      setSelectedClientId('');
      return;
    }

    const selectedStillExists = clients.some((client) => client.id === selectedClientId);
    if (!selectedClientId || !selectedStillExists) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  const filteredClients = useMemo(() => {
    const search = clientSearch.trim().toLowerCase();
    if (!search) return clients;
    return clients.filter((client) => client.name.toLowerCase().includes(search));
  }, [clientSearch, clients]);

  const filteredSites = useMemo(() => {
    const search = siteSearch.trim().toLowerCase();
    if (!search) return sites;
    return sites.filter((site) => {
      return (
        site.name.toLowerCase().includes(search) ||
        (site.address || '').toLowerCase().includes(search)
      );
    });
  }, [siteSearch, sites]);

  const clientOptions = clients.map((client) => ({
    value: client.id,
    label: client.name
  }));

  const resetClientModal = () => {
    setEditingClient(null);
    setClientName('');
    setClientProjectName('');
    setClientSiteName('');
    setClientSiteAddress('');
    setClientSiteLat('');
    setClientSiteLng('');
    setClientSiteRadius(DEFAULT_RADIUS);
    setClientError(null);
  };

  const openCreateClientModal = () => {
    resetClientModal();
    setIsClientModalOpen(true);
  };

  const openEditClientModal = (client: Client) => {
    setEditingClient(client);
    setClientName(client.name);
    setClientProjectName('');
    setClientSiteName('');
    setClientSiteAddress('');
    setClientSiteLat('');
    setClientSiteLng('');
    setClientSiteRadius(DEFAULT_RADIUS);
    setClientError(null);
    setIsClientModalOpen(true);
  };

  const closeClientModal = () => {
    setIsClientModalOpen(false);
    resetClientModal();
  };

  const resetSiteModal = () => {
    setEditingSite(null);
    setSiteError(null);
    setSiteForm({
      client_id: selectedClientId,
      name: '',
      address: '',
      lat: '',
      lng: '',
      radius_m: DEFAULT_RADIUS
    });
  };

  const openCreateSiteModal = () => {
    resetSiteModal();
    setIsSiteModalOpen(true);
  };

  const openEditSiteModal = (site: ClientSite) => {
    setEditingSite(site);
    setSiteError(null);
    setSiteForm({
      client_id: site.client,
      name: site.name,
      address: site.address || '',
      lat: site.lat || '',
      lng: site.lng || '',
      radius_m: String(site.radius_m || DEFAULT_RADIUS)
    });
    setIsSiteModalOpen(true);
  };

  const closeSiteModal = () => {
    setIsSiteModalOpen(false);
    resetSiteModal();
  };

  const handleSaveClient = async () => {
    const normalizedName = clientName.trim();
    const normalizedProjectName = clientProjectName.trim();
    const normalizedSiteName = clientSiteName.trim();

    if (!normalizedName) {
      setClientError('Client name is required.');
      return;
    }

    setClientError(null);
    try {
      if (editingClient) {
        const result = await updateClient.mutateAsync({
          id: editingClient.id,
          patch: { name: normalizedName }
        });
        if (!result.available) {
          setClientError('Client update endpoint is not available.');
          return;
        }
        toast.success('Client updated.');
      } else {
        if (!normalizedProjectName) {
          setClientError('Initial project name is required.');
          return;
        }

        let parsedSiteRadius: number | undefined;
        if (normalizedSiteName) {
          parsedSiteRadius = Number(clientSiteRadius);
          if (!Number.isFinite(parsedSiteRadius) || parsedSiteRadius < 1 || parsedSiteRadius > 5000) {
            setClientError('Site radius must be between 1 and 5000 meters.');
            return;
          }
        } else if (clientSiteAddress.trim() || clientSiteLat.trim() || clientSiteLng.trim()) {
          setClientError('Provide a site name to include site details.');
          return;
        }

        const result = await createClient.mutateAsync({
          name: normalizedName,
          initial_project_name: normalizedProjectName,
          initial_site_name: normalizedSiteName || undefined,
          initial_site_address: normalizedSiteName ? toNullableString(clientSiteAddress) : undefined,
          initial_site_lat: normalizedSiteName ? toNullableString(clientSiteLat) : undefined,
          initial_site_lng: normalizedSiteName ? toNullableString(clientSiteLng) : undefined,
          initial_site_radius_m: normalizedSiteName ? Math.round(parsedSiteRadius as number) : undefined,
        });
        if (!result.available) {
          setClientError('Client creation endpoint is not available.');
          return;
        }
        setSelectedClientId(result.data.id);
        toast.success('Client setup created.');
      }
      closeClientModal();
    } catch (error) {
      setClientError(getApiError(error));
    }
  };

  const handleSaveSite = async () => {
    const normalizedName = siteForm.name.trim();
    if (!siteForm.client_id) {
      setSiteError('Client is required.');
      return;
    }
    if (!normalizedName) {
      setSiteError('Site name is required.');
      return;
    }

    const radius = Number(siteForm.radius_m);
    if (!Number.isFinite(radius) || radius < 1 || radius > 5000) {
      setSiteError('Radius must be between 1 and 5000 meters.');
      return;
    }

    const payload = {
      client_id: siteForm.client_id,
      name: normalizedName,
      address: toNullableString(siteForm.address),
      lat: toNullableString(siteForm.lat),
      lng: toNullableString(siteForm.lng),
      radius_m: Math.round(radius)
    };

    setSiteError(null);
    try {
      if (editingSite) {
        const result = await updateSite.mutateAsync({ id: editingSite.id, patch: payload });
        if (!result.available) {
          setSiteError('Site update endpoint is not available.');
          return;
        }
        setSelectedClientId(result.data.client);
        toast.success('Site updated.');
      } else {
        const result = await createSite.mutateAsync(payload);
        if (!result.available) {
          setSiteError('Site creation endpoint is not available.');
          return;
        }
        setSelectedClientId(result.data.client);
        toast.success('Site created.');
      }
      closeSiteModal();
    } catch (error) {
      setSiteError(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Work Clients and Sites</h1>
        <p className="text-gray-500">
          Manage assignment master data without UUID entry. Client means the organization you serve; site means the physical location for that client.
        </p>
      </div>

      {clientsQuery.data?.available === false ? (
        <NotAvailableBanner
          title="Client and site management endpoints unavailable"
          description="The backend in this environment does not expose the required endpoints."
        />
      ) : null}

      <Card
        title="Clients"
        subtitle="Client: the business/customer organization your team is assigned to."
        action={
          <Button size="sm" className="w-full sm:w-auto" onClick={openCreateClientModal}>
            Add Client
          </Button>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <Input
            label="Search Clients"
            value={clientSearch}
            onChange={(e) => setClientSearch(e.target.value)}
            placeholder="Search by client name..."
          />
          <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm md:col-span-2">
            <p className="text-gray-500">Visible clients</p>
            <p className="font-semibold text-gray-900">{filteredClients.length}</p>
          </div>
        </div>

        {clientsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filteredClients.length ? (
          <div className="space-y-2">
            {filteredClients.map((client) => (
              <div key={client.id} className="rounded-lg border border-gray-100 bg-white p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{client.name}</p>
                    <p className="text-xs text-gray-500">Last updated: {new Date(client.updated_at).toLocaleString()}</p>
                  </div>
                  <div className="flex w-full gap-2 sm:w-auto">
                    <Button
                      size="sm"
                      className="flex-1 sm:flex-none"
                      variant="secondary"
                      onClick={() => setSelectedClientId(client.id)}
                    >
                      Manage Sites
                    </Button>
                    <Button size="sm" variant="ghost" className="flex-1 sm:flex-none" onClick={() => openEditClientModal(client)}>
                      Rename
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No clients found.</p>
        )}
      </Card>

      <Card
        title="Sites"
        subtitle="Site: a physical work location under a client, optionally with geofence coordinates."
        action={
          <Button size="sm" className="w-full sm:w-auto" onClick={openCreateSiteModal} disabled={!selectedClientId}>
            Add Site
          </Button>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Select
            label="Client"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            options={clientOptions}
            placeholder="Select client"
            hint="Only sites under this client are shown."
          />
          <Input
            label="Search Sites"
            value={siteSearch}
            onChange={(e) => setSiteSearch(e.target.value)}
            placeholder="Search site name or address..."
          />
        </div>

        {!selectedClientId ? (
          <p className="py-6 text-center text-gray-500">Select a client to view or create sites.</p>
        ) : sitesQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filteredSites.length ? (
          <div className="space-y-2">
            {filteredSites.map((site) => (
              <div key={site.id} className="rounded-lg border border-gray-100 bg-white p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{site.name}</p>
                    <p className="text-sm text-gray-600">{site.address || 'No address provided'}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Radius: {site.radius_m}m | Lat: {site.lat || '-'} | Lng: {site.lng || '-'}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => openEditSiteModal(site)}>
                    Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No sites found for this client.</p>
        )}
      </Card>

      <Modal
        isOpen={isClientModalOpen}
        onClose={closeClientModal}
        title={editingClient ? 'Rename Client' : 'Create Client'}
        footer={
          <>
            <Button variant="ghost" onClick={closeClientModal}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveClient}
              isLoading={createClient.isPending || updateClient.isPending}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Client Name"
            value={clientName}
            onChange={(e) => {
              setClientName(e.target.value);
              setClientError(null);
            }}
            placeholder="e.g. Acme Logistics"
            hint="Use the business/customer name that assignments will map to."
            error={clientError || undefined}
          />

          {!editingClient ? (
            <>
              <Input
                label="Initial Project Name"
                value={clientProjectName}
                onChange={(e) => {
                  setClientProjectName(e.target.value);
                  setClientError(null);
                }}
                placeholder="e.g. Payroll Migration"
                hint="Required so this client is immediately usable in assignments."
              />

              <Input
                label="Initial Site Name (optional)"
                value={clientSiteName}
                onChange={(e) => {
                  setClientSiteName(e.target.value);
                  setClientError(null);
                }}
                placeholder="e.g. Victoria Island Depot"
              />

              <Input
                label="Initial Site Address (optional)"
                value={clientSiteAddress}
                onChange={(e) => {
                  setClientSiteAddress(e.target.value);
                  setClientError(null);
                }}
                placeholder="Street, city, state"
              />

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Input
                  label="Initial Site Lat (optional)"
                  value={clientSiteLat}
                  onChange={(e) => {
                    setClientSiteLat(e.target.value);
                    setClientError(null);
                  }}
                  placeholder="e.g. 6.5244"
                />
                <Input
                  label="Initial Site Lng (optional)"
                  value={clientSiteLng}
                  onChange={(e) => {
                    setClientSiteLng(e.target.value);
                    setClientError(null);
                  }}
                  placeholder="e.g. 3.3792"
                />
                <Input
                  label="Initial Site Radius (m)"
                  type="number"
                  min={1}
                  max={5000}
                  value={clientSiteRadius}
                  onChange={(e) => {
                    setClientSiteRadius(e.target.value);
                    setClientError(null);
                  }}
                  hint="Only used when initial site name is provided."
                />
              </div>
            </>
          ) : null}
        </div>
      </Modal>

      <Modal
        isOpen={isSiteModalOpen}
        onClose={closeSiteModal}
        title={editingSite ? 'Edit Site' : 'Create Site'}
        footer={
          <>
            <Button variant="ghost" onClick={closeSiteModal}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveSite}
              isLoading={createSite.isPending || updateSite.isPending}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Client"
            value={siteForm.client_id}
            onChange={(e) => setSiteForm((prev) => ({ ...prev, client_id: e.target.value }))}
            options={clientOptions}
            placeholder="Select client"
            hint="Site will be available only under this client."
          />

          <Input
            label="Site Name"
            value={siteForm.name}
            onChange={(e) => setSiteForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Victoria Island Depot"
          />

          <Input
            label="Address"
            value={siteForm.address}
            onChange={(e) => setSiteForm((prev) => ({ ...prev, address: e.target.value }))}
            placeholder="Street, city, state"
            hint="Optional, but useful for assignment clarity."
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="Latitude"
              value={siteForm.lat}
              onChange={(e) => setSiteForm((prev) => ({ ...prev, lat: e.target.value }))}
              placeholder="e.g. 6.5244"
              hint="Optional"
            />
            <Input
              label="Longitude"
              value={siteForm.lng}
              onChange={(e) => setSiteForm((prev) => ({ ...prev, lng: e.target.value }))}
              placeholder="e.g. 3.3792"
              hint="Optional"
            />
            <Input
              label="Radius (m)"
              type="number"
              min={1}
              max={5000}
              value={siteForm.radius_m}
              onChange={(e) => setSiteForm((prev) => ({ ...prev, radius_m: e.target.value }))}
              hint="Geofence radius from 1 to 5000."
            />
          </div>

          {siteError ? <p className="text-sm text-red-600">{siteError}</p> : null}
        </div>
      </Modal>
    </div>
  );
}
