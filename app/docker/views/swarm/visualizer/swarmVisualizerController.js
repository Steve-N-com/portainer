angular.module('portainer.docker').directive('visualizerImageFallback', ['$parse', function ($parse) {
  return {
    restrict: 'A',
    link: function (scope, element, attrs) {
      var onError = $parse(attrs.visualizerImageFallback);
      var handleError = function () {
        scope.$evalAsync(function () { onError(scope); });
      };
      element.on('error', handleError);
      scope.$on('$destroy', function () { element.off('error', handleError); });
    },
  };
}]);

angular.module('portainer.docker').controller('SwarmVisualizerController', [
  '$q',
  '$scope',
  '$document',
  '$timeout',
  'NodeService',
  'ServiceService',
  'TaskService',
  'ContainerService',
  'EndpointProvider',
  'Notifications',
  'LocalStorage',
  function ($q, $scope, $document, $timeout, NodeService, ServiceService, TaskService, ContainerService, EndpointProvider, Notifications, LocalStorage) {
    $scope.Math = Math;

    $scope.formatMemoryBytes = function (bytes) {
      if (typeof bytes !== 'number' || !isFinite(bytes)) return 'Unavailable';
      var divisor = bytes >= 1073741824 ? 1073741824 : 1048576;
      var unit = divisor === 1073741824 ? ' GiB' : ' MiB';
      return (bytes / divisor).toFixed(2) + unit;
    };

    $scope.state = {
      ShowInformationPanel: true,
      ShowOptions: false,
      DisplayOnlyRunningTasks: false,
      DisplayNodeLabels: false,
      DisplayStandaloneContainers: true,
      DisplayResourceAllocations: true,
      DisplayActualResourceUsage: true,
      DisplayLimits: true,
      DisplayImage: true,
      DisplayRegistryIcons: false,
      EnableLinks: false,
      DisplayStatus: true,
      DisplayUptime: true,
      refreshRate: '5',
    };

    $scope.handleChangeDisplayOnlyRunningTasks = function handleChangeDisplayOnlyRunningTasks(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayOnlyRunningTasks = enabled;
        $scope.changeDisplayOnlyRunningTasks();
      });
    };

    $scope.handleChangeDisplayNodeLabels = function handleChangeDisplayNodeLabels(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayNodeLabels = enabled;
        $scope.changeDisplayNodeLabels();
      });
    };

    $scope.handleChangeDisplayStandaloneContainers = function handleChangeDisplayStandaloneContainers(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayStandaloneContainers = enabled;
        $scope.changeDisplayStandaloneContainers();
      });
    };

    $scope.handleChangeDisplayResourceAllocations = function handleChangeDisplayResourceAllocations(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayResourceAllocations = enabled;
        $scope.changeDisplayResourceAllocations();
      });
    };

    $scope.handleChangeDisplayActualResourceUsage = function handleChangeDisplayActualResourceUsage(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayActualResourceUsage = enabled;
        $scope.changeDisplayActualResourceUsage();
        if (enabled && $scope.state.DisplayResourceAllocations && $scope.nodes) {
          refreshNodeResourceUsage($scope.nodes);
        }
      });
    };

    $scope.handleChangeDisplayLimits = function handleChangeDisplayLimits(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayLimits = enabled;
        $scope.changeDisplayLimits();
      });
    };

    $scope.handleChangeEnableLinks = function handleChangeEnableLinks(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.EnableLinks = enabled;
        $scope.changeEnableLinks();
      });
    };

    $scope.handleChangeDisplayRegistryIcons = function handleChangeDisplayRegistryIcons(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayRegistryIcons = enabled;
        $scope.changeDisplayRegistryIcons();
      });
    };

    $scope.handleChangeDisplayImage = function handleChangeDisplayImage(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayImage = enabled;
        $scope.changeDisplayImage();
      });
    };

    $scope.handleChangeDisplayStatus = function handleChangeDisplayStatus(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayStatus = enabled;
        $scope.changeDisplayStatus();
      });
    };

    $scope.handleChangeDisplayUptime = function handleChangeDisplayUptime(enabled) {
      $scope.$evalAsync(() => {
        $scope.state.DisplayUptime = enabled;
        $scope.changeDisplayUptime();
      });
    };

    $scope.$on('$destroy', function () {
      stopRepeater();
    });

    $scope.changeShowInformationPanel = function (value) {
      $scope.state.ShowInformationPanel = value;
      LocalStorage.storeSwarmVisualizerSettings('show_info_panel', value);
    };

    $scope.changeShowOptions = function (value) {
      $scope.state.ShowOptions = value;
    };

    $scope.changeDisplayOnlyRunningTasks = function () {
      var value = $scope.state.DisplayOnlyRunningTasks;
      LocalStorage.storeSwarmVisualizerSettings('display_only_running_tasks', value);
    };

    $scope.changeDisplayNodeLabels = function () {
      var value = $scope.state.DisplayNodeLabels;
      LocalStorage.storeSwarmVisualizerSettings('display_node_labels', value);
    };

    $scope.changeDisplayStandaloneContainers = function () {
      var value = $scope.state.DisplayStandaloneContainers;
      LocalStorage.storeSwarmVisualizerSettings('display_standalone_containers', value);
    };

    $scope.changeDisplayResourceAllocations = function () {
      var value = $scope.state.DisplayResourceAllocations;
      LocalStorage.storeSwarmVisualizerSettings('display_resource_allocations', value);
    };

    $scope.changeDisplayActualResourceUsage = function () {
      var value = $scope.state.DisplayActualResourceUsage;
      LocalStorage.storeSwarmVisualizerSettings('display_actual_resource_usage', value);
    };

    $scope.changeDisplayLimits = function () {
      var value = $scope.state.DisplayLimits;
      LocalStorage.storeSwarmVisualizerSettings('display_limits', value);
    };

    $scope.changeEnableLinks = function () {
      LocalStorage.storeSwarmVisualizerSettings('enable_links', $scope.state.EnableLinks);
    };

    $scope.changeDisplayRegistryIcons = function () {
      LocalStorage.storeSwarmVisualizerSettings('display_registry_icons', $scope.state.DisplayRegistryIcons);
    };

    $scope.changeDisplayImage = function () {
      LocalStorage.storeSwarmVisualizerSettings('display_image', $scope.state.DisplayImage);
    };

    $scope.changeDisplayStatus = function () {
      LocalStorage.storeSwarmVisualizerSettings('display_status', $scope.state.DisplayStatus);
    };

    $scope.changeDisplayUptime = function () {
      LocalStorage.storeSwarmVisualizerSettings('display_uptime', $scope.state.DisplayUptime);
    };

    $scope.changeUpdateRepeater = function () {
      stopRepeater();
      setUpdateRepeater();
      $('#refreshRateChange').show();
      $('#refreshRateChange').fadeOut(1500);
      LocalStorage.storeSwarmVisualizerSettings('refresh_rate', $scope.state.refreshRate);
    };

    function stopRepeater() {
      var repeater = $scope.repeater;
      if (angular.isDefined(repeater)) {
        $timeout.cancel(repeater);
      }
    }

    function getClusterData() {
      return $q.all({
        nodes: NodeService.nodes(),
        services: ServiceService.services(),
        tasks: TaskService.tasks(),
        containers: ContainerService.containers(EndpointProvider.endpointID(), { all: true }),
      });
    }

    var standaloneContainerInspectionCache = new Map();
    var repositoryFaviconCache = new Map();
    var dockerHubSiteIcon = 'https://hub.docker.com/favicon.ico';

    function registryFromImage(image) {
      if (typeof image !== 'string' || !image.trim()) return null;
      var imageName = image.trim().split('@')[0];
      var parts = imageName.split('/');
      var firstPart = parts[0];

      // An image reference without an explicit registry is hosted on Docker Hub.
      if (parts.length === 1 || (firstPart.indexOf('.') === -1 && firstPart.indexOf(':') === -1 && firstPart !== 'localhost')) {
        return 'hub.docker.com';
      }

      return firstPart;
    }

    // Registry web interfaces are not standardized. Use known repository URLs
    // where possible and the registry's repository path otherwise.
    function repositoryUrlFromImage(image) {
      if (typeof image !== 'string' || !image.trim()) return null;
      var name = image.trim().split('@')[0];
      if (/^(sha256:[a-f0-9]+|[a-f0-9]{64})$/i.test(name)) return null;
      var registry = registryFromImage(name);
      var parts = name.split('/');
      var explicitRegistry = parts.length > 1 && (parts[0].indexOf('.') !== -1 || parts[0].indexOf(':') !== -1 || parts[0] === 'localhost');
      if (explicitRegistry) parts.shift();
      parts[parts.length - 1] = parts[parts.length - 1].split(':')[0];
      if (!parts.every(function (part) { return /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/i.test(part); })) return null;
      if (!/^(?:[a-z0-9-]+\.)*[a-z0-9-]+(?::[0-9]+)?$/i.test(registry)) return null;
      var repository = parts.map(encodeURIComponent).join('/');
      if (['hub.docker.com', 'docker.io', 'index.docker.io', 'registry-1.docker.io'].indexOf(registry) !== -1) {
        if (parts.length === 1) return 'https://hub.docker.com/_/' + repository;
        if (parts[0] === 'library' && parts.length === 2) return 'https://hub.docker.com/_/' + encodeURIComponent(parts[1]);
        return 'https://hub.docker.com/r/' + repository;
      }
      if (registry === 'ghcr.io' && parts.length > 1) {
        // For owner/package images, assume the repository has the same name as the package.
        // For owner/repository/package images, use the explicit repository component.
        var packageName = parts.length === 2 ? parts[1] : parts.slice(2).join('/');
        return 'https://github.com/' + encodeURIComponent(parts[0]) + '/' + encodeURIComponent(parts[1]) + '/pkgs/container/' + encodeURIComponent(packageName);
      }
      if (registry === 'docker.elastic.co') return 'https://www.docker.elastic.co/r/' + encodeURIComponent(parts[0]);
      if (registry === 'quay.io') return 'https://quay.io/repository/' + repository;
      if (registry === 'lscr.io' && parts[0] === 'linuxserver' && parts.length === 2) {
        return 'https://docs.linuxserver.io/images/docker-' + encodeURIComponent(parts[1]) + '/';
      }
      return 'https://' + registry + '/' + repository;
    }

    function fetchRepositoryFavicon(registry) {
      if (repositoryFaviconCache.has(registry)) return repositoryFaviconCache.get(registry);
      // Some registries use the favicon of their parent service instead.
      var faviconHost = {
        'docker.elastic.co': 'elastic.co',
        'ghcr.io': 'github.com',
      }[registry] || registry;
      var faviconUrl = 'https://' + faviconHost + '/favicon.ico';
      repositoryFaviconCache.set(registry, faviconUrl);
      return faviconUrl;
    }

    function assignRepositoryFavicon(workload, image) {
      workload.RepositoryUrl = repositoryUrlFromImage(image);
      var registry = registryFromImage(image);
      if (!registry || workload.RepositoryRegistry === registry) return;
      workload.RepositoryRegistry = registry;
      workload.RepositoryLogoUrl = fetchRepositoryFavicon(registry);
      workload.RepositoryLogoFailed = false;
    }

    $scope.handleRepositoryLogoError = function (workload) {
      if (workload.RepositoryLogoUrl !== dockerHubSiteIcon) workload.RepositoryLogoUrl = dockerHubSiteIcon;
      else workload.RepositoryLogoFailed = true;
    };

    function updateVisualizer(data) {
      var previousNodes = $scope.nodes || [];
      var previousContainers = $scope.containers || [];
      previousContainers.forEach(function (container) {
        if (container.Id && container.HostConfig) {
          standaloneContainerInspectionCache.set(container.Id, container.HostConfig);
        }
      });
      var containers = data.containers || [];
      var taskContainerIds = (data.tasks || [])
        .map(function (task) {
          return task.Status && task.Status.ContainerStatus && task.Status.ContainerStatus.ContainerID;
        })
        .filter(Boolean);
      var standaloneContainers = containers.filter(function (container) {
        var labels = container.Labels || {};
        return !labels['com.docker.swarm.service.id'] &&
          !labels['com.docker.swarm.task.id'] &&
          taskContainerIds.indexOf(container.Id) === -1 &&
          container.NodeName;
      });

      // The Docker containers list endpoint omits HostConfig resource limits.
      // Reuse inspected configuration while the container ID remains unchanged.
      var currentStandaloneContainerIds = new Set(standaloneContainers.map(function (container) { return container.Id; }));
      standaloneContainerInspectionCache.forEach(function (hostConfig, containerId) {
        if (!currentStandaloneContainerIds.has(containerId)) {
          standaloneContainerInspectionCache.delete(containerId);
        }
      });

      return $q.all(standaloneContainers.map(function (container) {
        var cachedHostConfig = standaloneContainerInspectionCache.get(container.Id);
        if (cachedHostConfig) {
          container.HostConfig = cachedHostConfig;
          return $q.when();
        }

        return ContainerService.inspect(EndpointProvider.endpointID(), container.Id, { nodeName: container.NodeName })
          .then(function (details) {
            container.HostConfig = details.HostConfig || {};
            standaloneContainerInspectionCache.set(container.Id, container.HostConfig);
          })
          .catch(function () {
            // Keep rendering usage even if an individual container cannot be inspected.
          });
      })).then(function () {
        $scope.nodes = data.nodes;
        $scope.services = data.services;
        $scope.tasks = data.tasks;
        $scope.containers = containers;
        (data.tasks || []).forEach(function (task) {
          assignRepositoryFavicon(task, task.Spec && task.Spec.ContainerSpec && task.Spec.ContainerSpec.Image);
        });
        standaloneContainers.forEach(function (container) {
          assignRepositoryFavicon(container, container.Image);
        });
        prepareVisualizerData(data.nodes, data.services, data.tasks, containers, previousNodes);
        if ($scope.state.DisplayResourceAllocations && $scope.state.DisplayActualResourceUsage) {
          return refreshNodeResourceUsage(data.nodes);
        }
        return $q.when();
      });
    }

    function setUpdateRepeater() {
      if ($scope.$destroyed) return;

      var refreshRate = $scope.state.refreshRate;
      $scope.repeater = $timeout(function () {
        getClusterData()
          .then(updateVisualizer)
          .then(function () {
            setUpdateRepeater();
          })
          .catch(function error(err) {
            stopRepeater();
            Notifications.error('Failure', err, 'Unable to retrieve cluster information');
          });
      }, refreshRate * 1000);
    }

    function assignServiceInfo(services, tasks) {
      for (var i = 0; i < services.length; i++) {
        var service = services[i];

        for (var j = 0; j < tasks.length; j++) {
          var task = tasks[j];

          if (task.ServiceId === service.Id) {
            task.ServiceName = service.Name;
            var serviceLabels = (service.Spec && service.Spec.Labels) || service.Labels || {};
            var stackName = serviceLabels['com.docker.stack.namespace'];
            if (!stackName && service.Name) {
              var stackNameSeparator = service.Name.indexOf('_');
              if (stackNameSeparator > 0) {
                stackName = service.Name.substring(0, stackNameSeparator);
              }
            }
            task.StackName = stackName;
          }
        }
      }
    }

    function assignTasksToNode(nodes, tasks, previousNodes) {
      var previousUsageByTask = new Map();
      previousNodes.forEach(function (node) {
        (node.Tasks || []).forEach(function (task) {
          if (task.Id && task.ResourceUsage) {
            previousUsageByTask.set(task.Id, task.ResourceUsage);
          }
        });
      });

      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        node.Tasks = [];

        for (var j = 0; j < tasks.length; j++) {
          var task = tasks[j];

          if (task.NodeId === node.Id) {
            task.ResourceUsage = previousUsageByTask.get(task.Id) || task.ResourceUsage || { cpuCores: null, memoryBytes: null };
            node.Tasks.push(task);
          }
        }
      }
    }

    function assignStandaloneContainersToNode(nodes, containers, tasks, previousNodes) {
      var previousUsageByContainer = new Map();
      (previousNodes || []).forEach(function (node) {
        (node.Containers || []).forEach(function (container) {
          if (container.Id && container.ResourceUsage) {
            previousUsageByContainer.set(container.Id, container.ResourceUsage);
          }
        });
      });
      nodes.forEach(function (node) {
        node.Containers = [];
      });

      // Use the task container IDs as the authoritative exclusion list. Swarm
      // container labels are not consistently present in every Agent response.
      var taskContainerIds = (tasks || [])
        .map(function (task) {
          return task.Status && task.Status.ContainerStatus && task.Status.ContainerStatus.ContainerID;
        })
        .filter(Boolean);

      containers.forEach(function (container) {
        var labels = container.Labels || {};

        // Swarm service containers are already represented by their Swarm tasks.
        if (labels['com.docker.swarm.service.id'] || labels['com.docker.swarm.task.id'] || taskContainerIds.indexOf(container.Id) !== -1) {
          return;
        }

        var nodeName = (container.NodeName || '').toLowerCase();
        if (!nodeName) {
          return;
        }

        var node = nodes.find(function (candidate) {
          return [candidate.Hostname, candidate.Name].some(function (name) {
            return name && name.toLowerCase() === nodeName;
          });
        });
        if (node) {
          container.ResourceUsage = previousUsageByContainer.get(container.Id) || container.ResourceUsage || { cpuCores: null, memoryBytes: null };
          node.Containers.push(container);
        }
      });
    }

    function isAllocatedTask(task) {
      var state = task.Status && task.Status.State;
      return task.DesiredState !== 'shutdown' && ['complete', 'failed', 'rejected', 'orphaned', 'remove', 'shutdown'].indexOf(state) === -1;
    }

    function sumTaskResources(tasks, resource, field) {
      return tasks.reduce(function (total, task) {
        var resources = task.Spec && task.Spec.Resources;
        var value = resources && resources[resource] && resources[resource][field];
        return total + (typeof value === 'number' && isFinite(value) ? value : 0);
      }, 0);
    }

    function countTasksWithoutResource(tasks, resource, field) {
      return tasks.filter(function (task) {
        var resources = task.Spec && task.Spec.Resources;
        return !(resources && resources[resource] && typeof resources[resource][field] === 'number');
      }).length;
    }

    function allocationForNode(node, capacity, field) {
      var allocatedTasks = node.Tasks.filter(isAllocatedTask);
      var standaloneContainers = node.Containers || [];
      var containerLimitField = field === 'NanoCPUs' ? 'NanoCpus' : 'Memory';
      var reserved = sumTaskResources(allocatedTasks, 'Reservations', field);
      if (field === 'MemoryBytes') {
        reserved += standaloneContainers.reduce(function (total, container) {
          var value = container.HostConfig && container.HostConfig.MemoryReservation;
          return total + (typeof value === 'number' && isFinite(value) && value > 0 ? value : 0);
        }, 0);
      }
      var limited = sumTaskResources(allocatedTasks, 'Limits', field) + standaloneContainers.reduce(function (total, container) {
        var value = container.HostConfig && container.HostConfig[containerLimitField];
        return total + (typeof value === 'number' && isFinite(value) && value > 0 ? value : 0);
      }, 0);
      var tasksWithoutLimit = countTasksWithoutResource(allocatedTasks, 'Limits', field) + standaloneContainers.filter(function (container) {
        var value = container.HostConfig && container.HostConfig[containerLimitField];
        return !(typeof value === 'number' && isFinite(value) && value > 0);
      }).length;
      var safeCapacity = typeof capacity === 'number' && capacity > 0 ? capacity : 0;

      return {
        capacity: safeCapacity,
        reserved: reserved,
        limited: limited,
        reservedPercent: safeCapacity ? Math.min((reserved / safeCapacity) * 100, 100) : 0,
        limitedPercent: safeCapacity ? Math.min((limited / safeCapacity) * 100, 100) : 0,
        reservedOverCapacity: safeCapacity > 0 && reserved > safeCapacity,
        limitedOverCapacity: safeCapacity > 0 && limited > safeCapacity,
        tasksWithoutLimit: tasksWithoutLimit,
        hasCapacity: safeCapacity > 0,
      };
    }

    var resourceUsageRequestInProgress = false;

    function refreshNodeResourceUsage(nodes) {
      if (resourceUsageRequestInProgress) return $q.when();
      resourceUsageRequestInProgress = true;
      var runningTasks = [];
      nodes.forEach(function (node) {
        (node.Tasks || []).forEach(function (task) {
          if (task.Status && task.Status.State === 'running' && task.ContainerId) {
            runningTasks.push({ node: node, task: task, containerId: task.ContainerId });
          }
        });
        (node.Containers || []).forEach(function (container) {
          if (container.State === 'running' && container.Id) {
            runningTasks.push({ node: node, container: container, containerId: container.Id });
          }
        });
      });

      var usageByNode = new Map();
      return $q.all(runningTasks.map(function (item) {
        return ContainerService.containerStats(item.containerId, { nodeName: item.node.Hostname })
          .then(function (stats) {
            var taskCpuCores = null;
            var cpuDelta = stats.CurrentCPUTotalUsage - stats.PreviousCPUTotalUsage;
            var systemDelta = stats.CurrentCPUSystemUsage - stats.PreviousCPUSystemUsage;
            if (systemDelta > 0 && cpuDelta >= 0) {
              taskCpuCores = (cpuDelta / systemDelta) * stats.CPUCores;
            }
            var taskMemoryBytes = typeof stats.MemoryUsage === 'number' && isFinite(stats.MemoryUsage) ? stats.MemoryUsage : null;
            var target = item.task || item.container;
            var previousUsage = target.ResourceUsage || {};
            target.ResourceUsage = {
              cpuCores: taskCpuCores !== null ? taskCpuCores : previousUsage.cpuCores,
              memoryBytes: taskMemoryBytes !== null ? taskMemoryBytes : previousUsage.memoryBytes,
            };

            var usage = usageByNode.get(item.node.Id) || { cpuCores: 0, memoryBytes: 0, cpuSamples: 0, memorySamples: 0 };
            if (taskCpuCores !== null) {
              usage.cpuCores += taskCpuCores;
              usage.cpuSamples += 1;
            }
            if (taskMemoryBytes !== null) {
              usage.memoryBytes += taskMemoryBytes;
              usage.memorySamples += 1;
            }
            usageByNode.set(item.node.Id, usage);
          })
          .catch(function () {
            // A task can disappear or move while statistics are being collected.
          });
      })).then(function () {
        nodes.forEach(function (node) {
          var usage = usageByNode.get(node.Id);
          var allocation = node.ResourceAllocation;
          if (!allocation) return;

          allocation.cpu.actual = usage && usage.cpuSamples ? usage.cpuCores : null;
          allocation.cpu.actualPercent = usage && usage.cpuSamples && allocation.cpu.capacity
            ? Math.min((usage.cpuCores * 1000000000 / allocation.cpu.capacity) * 100, 100)
            : 0;
          allocation.memory.actual = usage && usage.memorySamples ? usage.memoryBytes : null;
          allocation.memory.actualPercent = usage && usage.memorySamples && allocation.memory.capacity
            ? Math.min((usage.memoryBytes / allocation.memory.capacity) * 100, 100)
            : 0;
        });
        if (!$scope.$destroyed) $scope.$evalAsync();
      }).finally(function () {
        resourceUsageRequestInProgress = false;
      });
    }

    function assignNodeResourceAllocations(nodes, previousNodes) {
      var previousAllocations = new Map();
      previousNodes.forEach(function (node) {
        if (node.ResourceAllocation) {
          previousAllocations.set(node.Id, node.ResourceAllocation);
        }
      });

      nodes.forEach(function (node) {
        var previous = previousAllocations.get(node.Id);
        node.ResourceAllocation = {
          cpu: allocationForNode(node, node.CPUs, 'NanoCPUs'),
          memory: allocationForNode(node, node.Memory, 'MemoryBytes'),
        };

        if (previous) {
          ['cpu', 'memory'].forEach(function (resource) {
            node.ResourceAllocation[resource].actual = previous[resource].actual;
            node.ResourceAllocation[resource].actualPercent = previous[resource].actualPercent;
          });
        }
      });
    }

    function prepareVisualizerData(nodes, services, tasks, containers, previousNodes) {
      var visualizerData = {};

      assignServiceInfo(services, tasks);
      assignTasksToNode(nodes, tasks, previousNodes || []);
      assignStandaloneContainersToNode(nodes, containers || [], tasks || [], previousNodes || []);
      $scope.hasStandaloneContainers = nodes.some(function (node) {
        return node.Containers.length > 0;
      });
      assignNodeResourceAllocations(nodes, previousNodes || []);

      visualizerData.nodes = nodes;
      $scope.visualizerData = visualizerData;
    }

    function loadState() {
      var showInfoPanel = LocalStorage.getSwarmVisualizerSettings('show_info_panel');
      if (showInfoPanel !== undefined && showInfoPanel !== null) $scope.state.ShowInformationPanel = showInfoPanel;

      var displayOnlyRunningTasks = LocalStorage.getSwarmVisualizerSettings('display_only_running_tasks');
      if (displayOnlyRunningTasks !== undefined && displayOnlyRunningTasks !== null) $scope.state.DisplayOnlyRunningTasks = displayOnlyRunningTasks;

      var displayNodeLabels = LocalStorage.getSwarmVisualizerSettings('display_node_labels');
      if (displayNodeLabels !== undefined && displayNodeLabels !== null) $scope.state.DisplayNodeLabels = displayNodeLabels;

      var displayStandaloneContainers = LocalStorage.getSwarmVisualizerSettings('display_standalone_containers');
      if (displayStandaloneContainers !== undefined && displayStandaloneContainers !== null) $scope.state.DisplayStandaloneContainers = displayStandaloneContainers;

      var displayResourceAllocations = LocalStorage.getSwarmVisualizerSettings('display_resource_allocations');
      if (displayResourceAllocations !== undefined && displayResourceAllocations !== null) $scope.state.DisplayResourceAllocations = displayResourceAllocations;

      var displayActualResourceUsage = LocalStorage.getSwarmVisualizerSettings('display_actual_resource_usage');
      if (displayActualResourceUsage !== undefined && displayActualResourceUsage !== null) $scope.state.DisplayActualResourceUsage = displayActualResourceUsage;

      var displayLimits = LocalStorage.getSwarmVisualizerSettings('display_limits');
      if (displayLimits !== undefined && displayLimits !== null) $scope.state.DisplayLimits = displayLimits;

      var enableLinks = LocalStorage.getSwarmVisualizerSettings('enable_links');
      if (enableLinks !== undefined && enableLinks !== null) $scope.state.EnableLinks = enableLinks;

      var displayRegistryIcons = LocalStorage.getSwarmVisualizerSettings('display_registry_icons');
      if (displayRegistryIcons !== undefined && displayRegistryIcons !== null) $scope.state.DisplayRegistryIcons = displayRegistryIcons;

      var displayImage = LocalStorage.getSwarmVisualizerSettings('display_image');
      if (displayImage !== undefined && displayImage !== null) $scope.state.DisplayImage = displayImage;

      var displayStatus = LocalStorage.getSwarmVisualizerSettings('display_status');
      if (displayStatus !== undefined && displayStatus !== null) $scope.state.DisplayStatus = displayStatus;

      var displayUptime = LocalStorage.getSwarmVisualizerSettings('display_uptime');
      if (displayUptime !== undefined && displayUptime !== null) $scope.state.DisplayUptime = displayUptime;

      var refreshRate = LocalStorage.getSwarmVisualizerSettings('refresh_rate');
      if (refreshRate !== undefined && refreshRate !== null) $scope.state.refreshRate = refreshRate;
    }

    function initView() {
      getClusterData()
        .then(updateVisualizer)
        .then(function success() {
          setUpdateRepeater();
        })
        .catch(function error(err) {
          Notifications.error('Failure', err, 'Unable to initialize cluster visualizer');
        });

      loadState();
    }

    initView();
  },
]);
